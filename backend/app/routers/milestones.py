from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.project import MilestoneOut, MilestoneUpdate
from app.security.auth import AuthContext, get_current_context
from app.services import milestone_service

router = APIRouter(prefix="/api/milestones", tags=["Milestones"])


@router.patch("/{milestone_id}", response_model=MilestoneOut)
def update_milestone(
    milestone_id: str,
    payload: MilestoneUpdate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    return milestone_service.update_milestone(
        db, ctx.workspace.id, milestone_id, payload, actor=ctx.user.full_name, actor_type="user"
    )


@router.delete("/{milestone_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_milestone(
    milestone_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    milestone_service.delete_milestone(
        db, ctx.workspace.id, milestone_id, actor=ctx.user.full_name, actor_type="user"
    )
    return None
