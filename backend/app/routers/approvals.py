from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.project import ApprovalOut, ApprovalUpdate
from app.security.auth import AuthContext, get_current_context
from app.services import approval_service

router = APIRouter(prefix="/api/approvals", tags=["Approvals"])


@router.get("", response_model=List[ApprovalOut])
def list_approvals(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    project_id: Optional[str] = Query(default=None),
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    return approval_service.list_approvals(
        db, ctx.workspace.id, status_filter=status_filter, project_id=project_id
    )


@router.patch("/{approval_id}", response_model=ApprovalOut)
def update_approval(
    approval_id: str,
    payload: ApprovalUpdate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    return approval_service.update_approval(
        db, ctx.workspace.id, approval_id, payload, actor=ctx.user.full_name, actor_type="user"
    )
