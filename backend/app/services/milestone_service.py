from datetime import datetime, timezone
from typing import List
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models import Milestone
from app.schemas.project import MilestoneCreate, MilestoneUpdate
from app.services.activity_service import record_activity
from app.services.project_service import get_project_or_404


def serialize_milestone(m: Milestone) -> dict:
    return {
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


def list_project_milestones(db: Session, workspace_id: str, project_id: str) -> List[dict]:
    project = get_project_or_404(db, workspace_id, project_id)
    rows = (
        db.query(Milestone)
        .filter(Milestone.workspace_id == workspace_id, Milestone.project_id == project.id)
        .order_by(Milestone.due_date.asc().nulls_last(), Milestone.created_at.asc())
        .all()
    )
    return [serialize_milestone(m) for m in rows]


def create_milestone(
    db: Session,
    workspace_id: str,
    project_id: str,
    data: MilestoneCreate,
    *,
    actor: str,
    actor_type: str = "user",
) -> dict:
    project = get_project_or_404(db, workspace_id, project_id)
    completed_at = datetime.now(timezone.utc) if data.status == "completed" else None
    milestone = Milestone(
        workspace_id=workspace_id,
        project_id=project.id,
        title=data.title.strip(),
        description=data.description,
        due_date=data.due_date,
        status=data.status,
        completed_at=completed_at,
    )
    db.add(milestone)
    db.flush()
    record_activity(
        db,
        workspace_id=workspace_id,
        project_id=project.id,
        actor=actor,
        actor_type=actor_type,
        action_type="milestone.created",
        description=f"Created milestone '{milestone.title}' for '{project.name}'",
    )
    db.commit()
    db.refresh(milestone)
    return serialize_milestone(milestone)


def update_milestone(
    db: Session,
    workspace_id: str,
    milestone_id: str,
    data: MilestoneUpdate,
    *,
    actor: str,
    actor_type: str = "user",
) -> dict:
    milestone = (
        db.query(Milestone)
        .filter(Milestone.id == milestone_id, Milestone.workspace_id == workspace_id)
        .first()
    )
    if not milestone:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Milestone not found.")

    updates = data.model_dump(exclude_unset=True)
    changed = []
    for field, value in updates.items():
        if getattr(milestone, field) != value:
            setattr(milestone, field, value)
            changed.append(field)

    if "status" in updates:
        if updates["status"] == "completed":
            milestone.completed_at = datetime.now(timezone.utc)
        else:
            milestone.completed_at = None

    if changed:
        record_activity(
            db,
            workspace_id=workspace_id,
            project_id=milestone.project_id,
            actor=actor,
            actor_type=actor_type,
            action_type="milestone.updated",
            description=f"Updated milestone '{milestone.title}' ({', '.join(changed)})",
        )
    db.commit()
    db.refresh(milestone)
    return serialize_milestone(milestone)


def delete_milestone(
    db: Session,
    workspace_id: str,
    milestone_id: str,
    *,
    actor: str,
    actor_type: str = "user",
) -> None:
    milestone = (
        db.query(Milestone)
        .filter(Milestone.id == milestone_id, Milestone.workspace_id == workspace_id)
        .first()
    )
    if not milestone:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Milestone not found.")
    title = milestone.title
    pid = milestone.project_id
    db.delete(milestone)
    record_activity(
        db,
        workspace_id=workspace_id,
        project_id=pid,
        actor=actor,
        actor_type=actor_type,
        action_type="milestone.deleted",
        description=f"Deleted milestone '{title}'",
    )
    db.commit()
