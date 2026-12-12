from typing import List, Optional
from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Approval, Client, ClientPortal, Milestone, Project, Task
from app.schemas.project import ProjectCreate, ProjectUpdate
from app.services.activity_service import list_activities, record_activity
from app.services.client_service import find_or_create_client_by_name, get_client
from app.services.entitlement_service import ACTIVE_PROJECT_STATUSES, enforce_project_limit


def calculate_project_progress(project: Project, tasks: List[Task], milestones: List[Milestone]) -> int:
    total_tasks = len(tasks)
    completed_tasks = sum(1 for t in tasks if t.status == "completed")
    total_milestones = len(milestones)
    completed_milestones = sum(1 for m in milestones if m.status == "completed")

    if total_tasks > 0 and total_milestones > 0:
        task_pct = (completed_tasks / total_tasks) * 100
        milestone_pct = (completed_milestones / total_milestones) * 100
        return round(task_pct * 0.7 + milestone_pct * 0.3)
    if total_tasks > 0:
        return round((completed_tasks / total_tasks) * 100)
    if total_milestones > 0:
        return round((completed_milestones / total_milestones) * 100)
    return 100 if project.status == "completed" else 0


def build_portal_url(share_token: str) -> str:
    settings = get_settings()
    base = (settings.frontend_url if not settings.is_production else settings.public_app_url).rstrip("/")
    return f"{base}/portal/{share_token}"


def serialize_project(db: Session, project: Project) -> dict:
    tasks = db.query(Task).filter(Task.project_id == project.id).all()
    milestones = db.query(Milestone).filter(Milestone.project_id == project.id).all()
    pending_approvals = (
        db.query(Approval)
        .filter(Approval.project_id == project.id, Approval.status == "pending_review")
        .count()
    )
    active_portal = (
        db.query(ClientPortal)
        .filter(ClientPortal.project_id == project.id, ClientPortal.is_active == True)  # noqa: E712
        .first()
    )
    client_name = project.client.name if project.client else None
    return {
        "id": project.id,
        "workspace_id": project.workspace_id,
        "client_id": project.client_id,
        "client_name": client_name,
        "name": project.name,
        "description": project.description,
        "status": project.status,
        "priority": project.priority,
        "start_date": project.start_date,
        "deadline": project.deadline,
        "progress": calculate_project_progress(project, tasks, milestones),
        "task_count": len(tasks),
        "completed_task_count": sum(1 for t in tasks if t.status == "completed"),
        "milestone_count": len(milestones),
        "completed_milestone_count": sum(1 for m in milestones if m.status == "completed"),
        "pending_approval_count": pending_approvals,
        "portal_url": build_portal_url(active_portal.share_token) if active_portal else None,
        "created_at": project.created_at,
        "updated_at": project.updated_at,
    }


def list_projects(
    db: Session,
    workspace_id: str,
    *,
    status_filter: Optional[str] = None,
    priority_filter: Optional[str] = None,
    client_id: Optional[str] = None,
    client_name: Optional[str] = None,
    search: Optional[str] = None,
) -> List[dict]:
    query = db.query(Project).filter(Project.workspace_id == workspace_id)
    if status_filter:
        query = query.filter(Project.status == status_filter)
    if priority_filter:
        query = query.filter(Project.priority == priority_filter)
    if client_id:
        query = query.filter(Project.client_id == client_id)
    if client_name:
        query = query.join(Client, Project.client_id == Client.id).filter(
            func.lower(Client.name).like(f"%{client_name.strip().lower()}%")
        )
    if search:
        term = f"%{search.strip().lower()}%"
        query = query.filter(
            func.lower(Project.name).like(term) | func.lower(func.coalesce(Project.description, "")).like(term)
        )
    projects = query.order_by(Project.updated_at.desc()).all()
    return [serialize_project(db, p) for p in projects]


def get_project_or_404(db: Session, workspace_id: str, project_id: str) -> Project:
    project = db.query(Project).filter(Project.id == project_id, Project.workspace_id == workspace_id).first()
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
    return project


def get_project_detail(db: Session, workspace_id: str, project_id: str) -> dict:
    project = get_project_or_404(db, workspace_id, project_id)
    base = serialize_project(db, project)
    tasks = db.query(Task).filter(Task.project_id == project.id).order_by(Task.created_at.desc()).all()
    milestones = db.query(Milestone).filter(Milestone.project_id == project.id).order_by(Milestone.due_date.asc()).all()
    approvals = db.query(Approval).filter(Approval.project_id == project.id).order_by(Approval.created_at.desc()).all()
    active_portal = (
        db.query(ClientPortal)
        .filter(ClientPortal.project_id == project.id, ClientPortal.is_active == True)  # noqa: E712
        .first()
    )
    activities = list_activities(db, workspace_id, project_id=project.id, limit=50)

    base.update(
        {
            "client_company": project.client.company if project.client else None,
            "client_email": project.client.email if project.client else None,
            "tasks": [
                {
                    "id": t.id,
                    "project_id": t.project_id,
                    "project_name": project.name,
                    "title": t.title,
                    "description": t.description,
                    "status": t.status,
                    "priority": t.priority,
                    "assigned_to_id": t.assigned_to_id,
                    "due_date": t.due_date,
                    "created_at": t.created_at,
                    "updated_at": t.updated_at,
                }
                for t in tasks
            ],
            "milestones": [
                {
                    "id": m.id,
                    "project_id": m.project_id,
                    "title": m.title,
                    "description": m.description,
                    "due_date": m.due_date,
                    "status": m.status,
                    "completed_at": m.completed_at,
                    "created_at": m.created_at,
                    "updated_at": m.updated_at,
                }
                for m in milestones
            ],
            "approvals": [
                {
                    "id": a.id,
                    "project_id": a.project_id,
                    "project_name": project.name,
                    "client_id": a.client_id,
                    "client_name": project.client.name if project.client else None,
                    "title": a.title,
                    "description": a.description,
                    "status": a.status,
                    "feedback": a.feedback,
                    "submitted_at": a.submitted_at,
                    "reviewed_at": a.reviewed_at,
                    "created_at": a.created_at,
                    "updated_at": a.updated_at,
                }
                for a in approvals
            ],
            "activities": activities,
            "portal": (
                {
                    "id": active_portal.id,
                    "project_id": active_portal.project_id,
                    "portal_url": build_portal_url(active_portal.share_token),
                    "token": active_portal.share_token,
                    "is_active": active_portal.is_active,
                    "created_at": active_portal.created_at,
                }
                if active_portal
                else None
            ),
        }
    )
    return base


def create_project(
    db: Session,
    workspace_id: str,
    data: ProjectCreate,
    *,
    actor: str,
    actor_type: str = "user",
) -> dict:
    if data.status in ACTIVE_PROJECT_STATUSES:
        enforce_project_limit(db, workspace_id)

    resolved_client_id = None
    if data.client_id:
        client = get_client(db, workspace_id, data.client_id)
        resolved_client_id = client.id
    elif data.client_name and data.client_name.strip():
        client = find_or_create_client_by_name(
            db, workspace_id, data.client_name, actor=actor, actor_type=actor_type
        )
        resolved_client_id = client.id

    project = Project(
        workspace_id=workspace_id,
        client_id=resolved_client_id,
        name=data.name.strip(),
        description=data.description,
        status=data.status,
        priority=data.priority,
        start_date=data.start_date,
        deadline=data.deadline,
    )
    db.add(project)
    db.flush()

    source_suffix = " via Claude MCP" if actor_type == "claude" else ""
    record_activity(
        db,
        workspace_id=workspace_id,
        project_id=project.id,
        actor=actor,
        actor_type=actor_type,
        action_type="project.created",
        description=f"Created project '{project.name}'{source_suffix}",
    )
    db.commit()
    db.refresh(project)
    return serialize_project(db, project)


def update_project(
    db: Session,
    workspace_id: str,
    project_id: str,
    data: ProjectUpdate,
    *,
    actor: str,
    actor_type: str = "user",
) -> dict:
    project = get_project_or_404(db, workspace_id, project_id)
    updates = data.model_dump(exclude_unset=True)

    # Check active project limit if transitioning from completed/archived back to active status
    new_status = updates.get("status")
    if new_status in ACTIVE_PROJECT_STATUSES and project.status not in ACTIVE_PROJECT_STATUSES:
        enforce_project_limit(db, workspace_id)

    if "client_id" in updates and updates["client_id"]:
        get_client(db, workspace_id, updates["client_id"])

    changed_fields = []
    old_deadline = project.deadline
    for field, value in updates.items():
        if getattr(project, field) != value:
            setattr(project, field, value)
            changed_fields.append(field)

    if changed_fields:
        if "deadline" in changed_fields and old_deadline != project.deadline:
            desc = f"Updated deadline for '{project.name}' to {project.deadline}"
            action = "project.deadline_updated"
        else:
            desc = f"Updated project '{project.name}' ({', '.join(changed_fields)})"
            action = "project.updated"
        record_activity(
            db,
            workspace_id=workspace_id,
            project_id=project.id,
            actor=actor,
            actor_type=actor_type,
            action_type=action,
            description=desc,
        )

    db.commit()
    db.refresh(project)
    return serialize_project(db, project)


def delete_project(
    db: Session,
    workspace_id: str,
    project_id: str,
    *,
    actor: str,
    actor_type: str = "user",
) -> None:
    project = get_project_or_404(db, workspace_id, project_id)
    name = project.name
    db.delete(project)
    record_activity(
        db,
        workspace_id=workspace_id,
        project_id=None,
        actor=actor,
        actor_type=actor_type,
        action_type="project.deleted",
        description=f"Deleted project '{name}'",
    )
    db.commit()
