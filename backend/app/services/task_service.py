from typing import List, Optional
from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import Project, Task
from app.schemas.project import TaskCreate, TaskUpdate
from app.services.activity_service import record_activity
from app.services.project_service import get_project_or_404


def serialize_task(task: Task, project_name: Optional[str] = None) -> dict:
    return {
        "id": task.id,
        "project_id": task.project_id,
        "project_name": project_name or (task.project.name if task.project else None),
        "title": task.title,
        "description": task.description,
        "status": task.status,
        "priority": task.priority,
        "assigned_to_id": task.assigned_to_id,
        "due_date": task.due_date,
        "created_at": task.created_at,
        "updated_at": task.updated_at,
    }


def list_project_tasks(
    db: Session,
    workspace_id: str,
    project_id: str,
    *,
    status_filter: Optional[str] = None,
    search: Optional[str] = None,
) -> List[dict]:
    project = get_project_or_404(db, workspace_id, project_id)
    query = db.query(Task).filter(Task.workspace_id == workspace_id, Task.project_id == project.id)
    if status_filter:
        query = query.filter(Task.status == status_filter)
    if search:
        term = f"%{search.strip().lower()}%"
        query = query.filter(
            func.lower(Task.title).like(term) | func.lower(func.coalesce(Task.description, "")).like(term)
        )
    tasks = query.order_by(Task.created_at.desc()).all()
    return [serialize_task(t, project.name) for t in tasks]


def list_workspace_tasks(
    db: Session,
    workspace_id: str,
    *,
    status_filter: Optional[str] = None,
    project_id: Optional[str] = None,
    search: Optional[str] = None,
) -> List[dict]:
    query = db.query(Task).filter(Task.workspace_id == workspace_id)
    if status_filter:
        query = query.filter(Task.status == status_filter)
    if project_id:
        query = query.filter(Task.project_id == project_id)
    if search:
        term = f"%{search.strip().lower()}%"
        query = query.filter(
            func.lower(Task.title).like(term) | func.lower(func.coalesce(Task.description, "")).like(term)
        )
    tasks = query.order_by(Task.due_date.asc().nulls_last(), Task.created_at.desc()).all()
    pids = {t.project_id for t in tasks}
    pnames = dict(db.query(Project.id, Project.name).filter(Project.id.in_(pids)).all()) if pids else {}
    return [serialize_task(t, pnames.get(t.project_id)) for t in tasks]


def create_task(
    db: Session,
    workspace_id: str,
    project_id: str,
    data: TaskCreate,
    *,
    actor: str,
    actor_type: str = "user",
) -> dict:
    project = get_project_or_404(db, workspace_id, project_id)
    task = Task(
        workspace_id=workspace_id,
        project_id=project.id,
        title=data.title.strip(),
        description=data.description,
        status=data.status,
        priority=data.priority,
        assigned_to_id=data.assigned_to_id,
        due_date=data.due_date,
    )
    db.add(task)
    db.flush()
    suffix = " via Claude MCP" if actor_type == "claude" else ""
    record_activity(
        db,
        workspace_id=workspace_id,
        project_id=project.id,
        actor=actor,
        actor_type=actor_type,
        action_type="task.created",
        description=f"Added task '{task.title}' to '{project.name}'{suffix}",
    )
    db.commit()
    db.refresh(task)
    return serialize_task(task, project.name)


def update_task(
    db: Session,
    workspace_id: str,
    task_id: str,
    data: TaskUpdate,
    *,
    actor: str,
    actor_type: str = "user",
) -> dict:
    task = db.query(Task).filter(Task.id == task_id, Task.workspace_id == workspace_id).first()
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")

    updates = data.model_dump(exclude_unset=True)
    changed = []
    for field, value in updates.items():
        if getattr(task, field) != value:
            setattr(task, field, value)
            changed.append(field)

    if changed:
        record_activity(
            db,
            workspace_id=workspace_id,
            project_id=task.project_id,
            actor=actor,
            actor_type=actor_type,
            action_type="task.updated",
            description=f"Updated task '{task.title}' ({', '.join(changed)})",
        )
    db.commit()
    db.refresh(task)
    return serialize_task(task)


def delete_task(
    db: Session,
    workspace_id: str,
    task_id: str,
    *,
    actor: str,
    actor_type: str = "user",
) -> None:
    task = db.query(Task).filter(Task.id == task_id, Task.workspace_id == workspace_id).first()
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")
    title = task.title
    pid = task.project_id
    db.delete(task)
    record_activity(
        db,
        workspace_id=workspace_id,
        project_id=pid,
        actor=actor,
        actor_type=actor_type,
        action_type="task.deleted",
        description=f"Deleted task '{title}'",
    )
    db.commit()
