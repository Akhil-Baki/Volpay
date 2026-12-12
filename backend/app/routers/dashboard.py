from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.project import ActivityOut, DashboardSummaryOut
from app.security.auth import AuthContext, get_current_context
from app.services import activity_service, dashboard_service

router = APIRouter(tags=["Dashboard & Activity"])


@router.get("/api/dashboard/summary", response_model=DashboardSummaryOut)
def dashboard_summary(
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    return dashboard_service.get_dashboard_summary(db, ctx.workspace.id)


@router.get("/api/activity", response_model=List[ActivityOut])
def activity_feed(
    project_id: Optional[str] = Query(default=None),
    actor_type: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    return activity_service.list_activities(
        db, ctx.workspace.id, project_id=project_id, actor_type=actor_type, limit=limit
    )
