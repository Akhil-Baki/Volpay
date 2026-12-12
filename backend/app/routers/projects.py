from typing import List, Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.project import (
    ApprovalCreate,
    ApprovalOut,
    MilestoneCreate,
    MilestoneOut,
    PortalOut,
    ProjectCreate,
    ProjectDetailOut,
    ProjectOut,
    ProjectUpdate,
    TaskCreate,
    TaskOut,
)
from app.security.auth import AuthContext, get_current_context
from app.services import approval_service, milestone_service, portal_service, project_service, task_service

router = APIRouter(prefix="/api/projects", tags=["Projects"])


@router.get("", response_model=List[ProjectOut])
def list_projects(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    priority: Optional[str] = Query(default=None),
    client_id: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    return project_service.list_projects(
        db,
        ctx.workspace.id,
        status_filter=status_filter,
        priority_filter=priority,
        client_id=client_id,
        search=search,
    )


@router.post("", response_model=ProjectOut, status_code=status.HTTP_201_CREATED)
def create_project(
    payload: ProjectCreate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    return project_service.create_project(
        db, ctx.workspace.id, payload, actor=ctx.user.full_name, actor_type="user"
    )


@router.get("/{project_id}", response_model=ProjectDetailOut)
def get_project(
    project_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    return project_service.get_project_detail(db, ctx.workspace.id, project_id)


@router.patch("/{project_id}", response_model=ProjectOut)
def update_project(
    project_id: str,
    payload: ProjectUpdate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    return project_service.update_project(
        db, ctx.workspace.id, project_id, payload, actor=ctx.user.full_name, actor_type="user"
    )


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(
    project_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    project_service.delete_project(
        db, ctx.workspace.id, project_id, actor=ctx.user.full_name, actor_type="user"
    )
    return None


# --- Project Tasks ---

@router.get("/{project_id}/tasks", response_model=List[TaskOut])
def list_project_tasks(
    project_id: str,
    status_filter: Optional[str] = Query(default=None, alias="status"),
    search: Optional[str] = Query(default=None),
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    return task_service.list_project_tasks(
        db, ctx.workspace.id, project_id, status_filter=status_filter, search=search
    )


@router.post("/{project_id}/tasks", response_model=TaskOut, status_code=status.HTTP_201_CREATED)
def create_project_task(
    project_id: str,
    payload: TaskCreate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    return task_service.create_task(
        db, ctx.workspace.id, project_id, payload, actor=ctx.user.full_name, actor_type="user"
    )


# --- Project Milestones ---

@router.get("/{project_id}/milestones", response_model=List[MilestoneOut])
def list_project_milestones(
    project_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    return milestone_service.list_project_milestones(db, ctx.workspace.id, project_id)


@router.post("/{project_id}/milestones", response_model=MilestoneOut, status_code=status.HTTP_201_CREATED)
def create_project_milestone(
    project_id: str,
    payload: MilestoneCreate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    return milestone_service.create_milestone(
        db, ctx.workspace.id, project_id, payload, actor=ctx.user.full_name, actor_type="user"
    )


# --- Project Approvals ---

@router.post("/{project_id}/approvals", response_model=ApprovalOut, status_code=status.HTTP_201_CREATED)
def create_project_approval(
    project_id: str,
    payload: ApprovalCreate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    return approval_service.create_approval(
        db, ctx.workspace.id, project_id, payload, actor=ctx.user.full_name, actor_type="user"
    )


# --- Project Client Portal ---

@router.post("/{project_id}/portal/publish", response_model=PortalOut)
def publish_portal(
    project_id: str,
    regenerate: bool = Query(default=False),
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    return portal_service.publish_project_portal(
        db,
        ctx.workspace.id,
        project_id,
        actor=ctx.user.full_name,
        actor_type="user",
        regenerate=regenerate,
    )


@router.delete("/{project_id}/portal", status_code=status.HTTP_204_NO_CONTENT)
def revoke_portal(
    project_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    portal_service.revoke_project_portal(
        db, ctx.workspace.id, project_id, actor=ctx.user.full_name, actor_type="user"
    )
    return None
