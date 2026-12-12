from datetime import date
from sqlalchemy.orm import Session

from app.models import Approval, Project, Task
from app.services.activity_service import list_activities
from app.services.approval_service import list_approvals
from app.services.entitlement_service import ACTIVE_PROJECT_STATUSES
from app.services.project_service import serialize_project
from app.services.task_service import serialize_task


def get_dashboard_summary(db: Session, workspace_id: str) -> dict:
    today = date.today()
    all_projects = (
        db.query(Project)
        .filter(Project.workspace_id == workspace_id)
        .order_by(Project.updated_at.desc())
        .all()
    )
    total_projects = len(all_projects)
    active_projects = sum(1 for p in all_projects if p.status in ACTIVE_PROJECT_STATUSES)

    pending_approvals_all = list_approvals(db, workspace_id, status_filter="pending_review")
    pending_approvals_count = len(pending_approvals_all)

    overdue_tasks_count = (
        db.query(Task)
        .filter(
            Task.workspace_id == workspace_id,
            Task.status != "completed",
            Task.due_date.isnot(None),
            Task.due_date < today,
        )
        .count()
    )

    upcoming_tasks = (
        db.query(Task)
        .filter(
            Task.workspace_id == workspace_id,
            Task.status != "completed",
            Task.due_date.isnot(None),
        )
        .order_by(Task.due_date.asc())
        .limit(8)
        .all()
    )
    project_name_map = {p.id: p.name for p in all_projects}

    return {
        "total_projects": total_projects,
        "active_projects": active_projects,
        "pending_approvals_count": pending_approvals_count,
        "overdue_tasks_count": overdue_tasks_count,
        "recent_projects": [serialize_project(db, p) for p in all_projects[:6]],
        "upcoming_deadlines": [serialize_task(t, project_name_map.get(t.project_id)) for t in upcoming_tasks],
        "pending_approvals": pending_approvals_all[:6],
        "recent_activity": list_activities(db, workspace_id, limit=12),
    }
