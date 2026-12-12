from datetime import datetime, timezone
from typing import List, Optional
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models import Approval, Client, Project
from app.schemas.project import ApprovalCreate, ApprovalUpdate
from app.services.activity_service import record_activity
from app.services.project_service import get_project_or_404


def serialize_approval(
    a: Approval,
    project_name: Optional[str] = None,
    client_name: Optional[str] = None,
) -> dict:
    return {
        "id": a.id,
        "project_id": a.project_id,
        "project_name": project_name or (a.project.name if a.project else None),
        "client_id": a.client_id,
        "client_name": client_name or (a.client.name if a.client else None),
        "title": a.title,
        "description": a.description,
        "status": a.status,
        "feedback": a.feedback,
        "submitted_at": a.submitted_at,
        "reviewed_at": a.reviewed_at,
        "created_at": a.created_at,
        "updated_at": a.updated_at,
    }


def list_approvals(
    db: Session,
    workspace_id: str,
    *,
    status_filter: Optional[str] = None,
    project_id: Optional[str] = None,
) -> List[dict]:
    query = db.query(Approval).filter(Approval.workspace_id == workspace_id)
    if status_filter:
        query = query.filter(Approval.status == status_filter)
    if project_id:
        query = query.filter(Approval.project_id == project_id)
    rows = query.order_by(Approval.created_at.desc()).all()

    pids = {r.project_id for r in rows}
    cids = {r.client_id for r in rows if r.client_id}
    pnames = dict(db.query(Project.id, Project.name).filter(Project.id.in_(pids)).all()) if pids else {}
    cnames = dict(db.query(Client.id, Client.name).filter(Client.id.in_(cids)).all()) if cids else {}
    return [serialize_approval(r, pnames.get(r.project_id), cnames.get(r.client_id)) for r in rows]


def create_approval(
    db: Session,
    workspace_id: str,
    project_id: str,
    data: ApprovalCreate,
    *,
    actor: str,
    actor_type: str = "user",
) -> dict:
    project = get_project_or_404(db, workspace_id, project_id)
    now = datetime.now(timezone.utc)
    approval = Approval(
        workspace_id=workspace_id,
        project_id=project.id,
        client_id=project.client_id,
        title=data.title.strip(),
        description=data.description,
        status=data.status,
        submitted_at=now if data.status == "pending_review" else None,
    )
    db.add(approval)
    db.flush()
    record_activity(
        db,
        workspace_id=workspace_id,
        project_id=project.id,
        actor=actor,
        actor_type=actor_type,
        action_type="approval.created",
        description=f"Submitted deliverable '{approval.title}' for review",
    )
    db.commit()
    db.refresh(approval)
    return serialize_approval(approval, project.name, project.client.name if project.client else None)


def update_approval(
    db: Session,
    workspace_id: str,
    approval_id: str,
    data: ApprovalUpdate,
    *,
    actor: str,
    actor_type: str = "user",
) -> dict:
    approval = (
        db.query(Approval)
        .filter(Approval.id == approval_id, Approval.workspace_id == workspace_id)
        .first()
    )
    if not approval:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Approval not found.")

    updates = data.model_dump(exclude_unset=True)
    now = datetime.now(timezone.utc)
    old_status = approval.status

    for field, value in updates.items():
        setattr(approval, field, value)

    if "status" in updates and updates["status"] != old_status:
        if updates["status"] == "pending_review":
            approval.submitted_at = now
        elif updates["status"] in {"approved", "changes_requested"}:
            approval.reviewed_at = now

    record_activity(
        db,
        workspace_id=workspace_id,
        project_id=approval.project_id,
        actor=actor,
        actor_type=actor_type,
        action_type="approval.updated",
        description=f"Updated deliverable '{approval.title}' (status: {approval.status})",
    )
    db.commit()
    db.refresh(approval)
    return serialize_approval(approval)
