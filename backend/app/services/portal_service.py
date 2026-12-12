from datetime import datetime, timezone
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models import Activity, Approval, ClientPortal, Milestone, Project, Task, Workspace
from app.schemas.project import PortalReviewRequest
from app.security.auth import generate_secure_token, hash_token
from app.services.activity_service import record_activity
from app.services.project_service import build_portal_url, calculate_project_progress, get_project_or_404


def publish_project_portal(
    db: Session,
    workspace_id: str,
    project_id: str,
    *,
    actor: str,
    actor_type: str = "user",
    regenerate: bool = False,
) -> dict:
    project = get_project_or_404(db, workspace_id, project_id)
    existing = (
        db.query(ClientPortal)
        .filter(ClientPortal.project_id == project.id, ClientPortal.is_active == True)  # noqa: E712
        .first()
    )
    if existing and not regenerate:
        return {
            "id": existing.id,
            "project_id": existing.project_id,
            "portal_url": build_portal_url(existing.share_token),
            "token": existing.share_token,
            "is_active": existing.is_active,
            "created_at": existing.created_at,
        }

    now = datetime.now(timezone.utc)
    if existing:
        existing.is_active = False
        existing.revoked_at = now

    raw_token = generate_secure_token(32)
    portal = ClientPortal(
        workspace_id=workspace_id,
        project_id=project.id,
        token_hash=hash_token(raw_token),
        share_token=raw_token,
        is_active=True,
    )
    db.add(portal)
    db.flush()

    action_desc = (
        f"Regenerated client portal link for '{project.name}'"
        if regenerate
        else f"Published client portal for '{project.name}'"
    )
    record_activity(
        db,
        workspace_id=workspace_id,
        project_id=project.id,
        actor=actor,
        actor_type=actor_type,
        action_type="portal.published",
        description=action_desc,
    )
    db.commit()
    db.refresh(portal)

    return {
        "id": portal.id,
        "project_id": portal.project_id,
        "portal_url": build_portal_url(portal.share_token),
        "token": portal.share_token,
        "is_active": portal.is_active,
        "created_at": portal.created_at,
    }


def revoke_project_portal(
    db: Session,
    workspace_id: str,
    project_id: str,
    *,
    actor: str,
    actor_type: str = "user",
) -> None:
    project = get_project_or_404(db, workspace_id, project_id)
    portals = (
        db.query(ClientPortal)
        .filter(ClientPortal.project_id == project.id, ClientPortal.is_active == True)  # noqa: E712
        .all()
    )
    now = datetime.now(timezone.utc)
    for portal in portals:
        portal.is_active = False
        portal.revoked_at = now

    if portals:
        record_activity(
            db,
            workspace_id=workspace_id,
            project_id=project.id,
            actor=actor,
            actor_type=actor_type,
            action_type="portal.revoked",
            description=f"Revoked client portal link for '{project.name}'",
        )
    db.commit()


def _resolve_active_portal(db: Session, raw_token: str) -> ClientPortal:
    token_digest = hash_token(raw_token)
    portal = (
        db.query(ClientPortal)
        .filter(ClientPortal.token_hash == token_digest, ClientPortal.is_active == True)  # noqa: E712
        .first()
    )
    if not portal:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Client portal link is invalid or has been revoked.",
        )
    return portal


def get_public_portal_by_token(db: Session, raw_token: str) -> dict:
    portal = _resolve_active_portal(db, raw_token)
    project = db.query(Project).filter(Project.id == portal.project_id).first()
    workspace = db.query(Workspace).filter(Workspace.id == portal.workspace_id).first()
    if not project or not workspace:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Portal project not found.")

    tasks = db.query(Task).filter(Task.project_id == project.id).all()
    milestones = (
        db.query(Milestone)
        .filter(Milestone.project_id == project.id)
        .order_by(Milestone.due_date.asc().nulls_last())
        .all()
    )
    # Only expose non-draft approvals to the client
    approvals = (
        db.query(Approval)
        .filter(Approval.project_id == project.id, Approval.status != "draft")
        .order_by(Approval.created_at.desc())
        .all()
    )
    # Client-visible activity updates (exclude internal/sensitive actions)
    visible_actions = {
        "project.created",
        "milestone.created",
        "milestone.updated",
        "approval.created",
        "approval.approved",
        "approval.changes_requested",
        "portal.published",
    }
    activities = (
        db.query(Activity)
        .filter(Activity.project_id == project.id, Activity.action_type.in_(visible_actions))
        .order_by(Activity.created_at.desc())
        .limit(15)
        .all()
    )

    return {
        "project_name": project.name,
        "agency_name": workspace.name,
        "client_name": project.client.name if project.client else None,
        "description": project.description,
        "status": project.status,
        "progress": calculate_project_progress(project, tasks, milestones),
        "deadline": project.deadline,
        "completed_tasks": [
            {"title": t.title, "status": t.status, "due_date": t.due_date}
            for t in tasks
            if t.status == "completed"
        ],
        "upcoming_milestones": [
            {
                "title": m.title,
                "description": m.description,
                "due_date": m.due_date,
                "status": m.status,
            }
            for m in milestones
        ],
        "approvals": [
            {
                "id": a.id,
                "title": a.title,
                "description": a.description,
                "status": a.status,
                "feedback": a.feedback,
                "submitted_at": a.submitted_at,
                "reviewed_at": a.reviewed_at,
            }
            for a in approvals
        ],
        "updates": [
            {
                "description": act.description,
                "actor_type": act.actor_type,
                "created_at": act.created_at.isoformat(),
            }
            for act in activities
        ],
    }


def submit_portal_review(
    db: Session,
    raw_token: str,
    approval_id: str,
    review: PortalReviewRequest,
) -> dict:
    portal = _resolve_active_portal(db, raw_token)
    project = db.query(Project).filter(Project.id == portal.project_id).first()
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    approval = (
        db.query(Approval)
        .filter(
            Approval.id == approval_id,
            Approval.project_id == portal.project_id,
            Approval.workspace_id == portal.workspace_id,
            Approval.status != "draft",
        )
        .first()
    )
    if not approval:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Approval request not found.")

    approval.status = review.decision
    approval.feedback = review.feedback.strip() if review.feedback else None
    approval.reviewed_at = datetime.now(timezone.utc)

    client_actor = project.client.name if project.client else "Client"
    if review.decision == "approved":
        action_type = "approval.approved"
        desc = f"{client_actor} approved deliverable '{approval.title}'"
    else:
        action_type = "approval.changes_requested"
        desc = f"{client_actor} requested changes on '{approval.title}'"
        if approval.feedback:
            desc += f": {approval.feedback[:120]}"

    record_activity(
        db,
        workspace_id=portal.workspace_id,
        project_id=portal.project_id,
        actor=client_actor,
        actor_type="client",
        action_type=action_type,
        description=desc,
    )
    db.commit()
    db.refresh(approval)

    return {
        "id": approval.id,
        "title": approval.title,
        "description": approval.description,
        "status": approval.status,
        "feedback": approval.feedback,
        "submitted_at": approval.submitted_at,
        "reviewed_at": approval.reviewed_at,
    }
