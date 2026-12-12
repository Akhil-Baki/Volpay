from typing import List, Optional
from sqlalchemy.orm import Session

from app.models import Activity, Project


def record_activity(
    db: Session,
    *,
    workspace_id: str,
    actor: str,
    actor_type: str,
    action_type: str,
    description: str,
    project_id: Optional[str] = None,
) -> Activity:
    activity = Activity(
        workspace_id=workspace_id,
        project_id=project_id,
        actor=actor,
        actor_type=actor_type,
        action_type=action_type,
        description=description,
    )
    db.add(activity)
    return activity


def serialize_activity(activity: Activity, project_name: Optional[str] = None) -> dict:
    return {
        "id": activity.id,
        "workspace_id": activity.workspace_id,
        "project_id": activity.project_id,
        "project_name": project_name or (activity.project.name if activity.project else None),
        "actor": activity.actor,
        "actor_type": activity.actor_type,
        "action_type": activity.action_type,
        "description": activity.description,
        "created_at": activity.created_at,
    }


def list_activities(
    db: Session,
    workspace_id: str,
    *,
    project_id: Optional[str] = None,
    actor_type: Optional[str] = None,
    limit: int = 50,
) -> List[dict]:
    query = db.query(Activity).filter(Activity.workspace_id == workspace_id)
    if project_id:
        query = query.filter(Activity.project_id == project_id)
    if actor_type:
        query = query.filter(Activity.actor_type == actor_type)

    rows = query.order_by(Activity.created_at.desc()).limit(min(max(limit, 1), 200)).all()
    project_ids = {r.project_id for r in rows if r.project_id}
    project_names = {}
    if project_ids:
        for pid, pname in db.query(Project.id, Project.name).filter(Project.id.in_(project_ids)).all():
            project_names[pid] = pname
    return [serialize_activity(r, project_names.get(r.project_id)) for r in rows]
