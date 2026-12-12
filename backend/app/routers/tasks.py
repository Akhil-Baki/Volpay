from typing import List, Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.project import TaskOut, TaskUpdate
from app.security.auth import AuthContext, get_current_context
from app.services import task_service

router = APIRouter(prefix="/api/tasks", tags=["Tasks"])


@router.get("", response_model=List[TaskOut])
def list_tasks(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    project_id: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    return task_service.list_workspace_tasks(
        db, ctx.workspace.id, status_filter=status_filter, project_id=project_id, search=search
    )


@router.patch("/{task_id}", response_model=TaskOut)
def update_task(
    task_id: str,
    payload: TaskUpdate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    return task_service.update_task(
        db, ctx.workspace.id, task_id, payload, actor=ctx.user.full_name, actor_type="user"
    )


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(
    task_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    task_service.delete_task(
        db, ctx.workspace.id, task_id, actor=ctx.user.full_name, actor_type="user"
    )
    return None
