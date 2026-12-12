from typing import List, Optional
from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import Client, Project
from app.schemas.project import ClientCreate, ClientUpdate
from app.services.activity_service import record_activity
from app.services.entitlement_service import enforce_client_limit


def _serialize_client(client: Client, project_count: int = 0) -> dict:
    return {
        "id": client.id,
        "workspace_id": client.workspace_id,
        "name": client.name,
        "email": client.email,
        "company": client.company,
        "contact_info": client.contact_info,
        "notes": client.notes,
        "project_count": project_count,
        "created_at": client.created_at,
        "updated_at": client.updated_at,
    }


def list_clients(db: Session, workspace_id: str, search: Optional[str] = None) -> List[dict]:
    query = db.query(Client).filter(Client.workspace_id == workspace_id)
    if search:
        term = f"%{search.strip().lower()}%"
        query = query.filter(
            func.lower(Client.name).like(term)
            | func.lower(func.coalesce(Client.company, "")).like(term)
            | func.lower(func.coalesce(Client.email, "")).like(term)
        )
    clients = query.order_by(Client.created_at.desc()).all()
    counts = dict(
        db.query(Project.client_id, func.count(Project.id))
        .filter(Project.workspace_id == workspace_id, Project.client_id.isnot(None))
        .group_by(Project.client_id)
        .all()
    )
    return [_serialize_client(c, counts.get(c.id, 0)) for c in clients]


def get_client(db: Session, workspace_id: str, client_id: str) -> Client:
    client = db.query(Client).filter(Client.id == client_id, Client.workspace_id == workspace_id).first()
    if not client:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Client not found.")
    return client


def find_or_create_client_by_name(
    db: Session,
    workspace_id: str,
    client_name: str,
    *,
    actor: str,
    actor_type: str,
) -> Client:
    clean_name = client_name.strip()
    existing = (
        db.query(Client)
        .filter(Client.workspace_id == workspace_id, func.lower(Client.name) == clean_name.lower())
        .first()
    )
    if existing:
        return existing

    enforce_client_limit(db, workspace_id)
    client = Client(workspace_id=workspace_id, name=clean_name, company=clean_name)
    db.add(client)
    db.flush()
    record_activity(
        db,
        workspace_id=workspace_id,
        actor=actor,
        actor_type=actor_type,
        action_type="client.created",
        description=f"Added client '{clean_name}'",
    )
    return client


def create_client(
    db: Session,
    workspace_id: str,
    data: ClientCreate,
    *,
    actor: str,
    actor_type: str = "user",
) -> dict:
    enforce_client_limit(db, workspace_id)
    client = Client(
        workspace_id=workspace_id,
        name=data.name.strip(),
        email=str(data.email) if data.email else None,
        company=data.company.strip() if data.company else None,
        contact_info=data.contact_info.strip() if data.contact_info else None,
        notes=data.notes,
    )
    db.add(client)
    db.flush()
    record_activity(
        db,
        workspace_id=workspace_id,
        actor=actor,
        actor_type=actor_type,
        action_type="client.created",
        description=f"Added client '{client.name}'",
    )
    db.commit()
    db.refresh(client)
    return _serialize_client(client, 0)


def update_client(
    db: Session,
    workspace_id: str,
    client_id: str,
    data: ClientUpdate,
    *,
    actor: str,
    actor_type: str = "user",
) -> dict:
    client = get_client(db, workspace_id, client_id)
    updates = data.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if field == "email" and value is not None:
            value = str(value)
        setattr(client, field, value)
    record_activity(
        db,
        workspace_id=workspace_id,
        actor=actor,
        actor_type=actor_type,
        action_type="client.updated",
        description=f"Updated client '{client.name}'",
    )
    db.commit()
    db.refresh(client)
    project_count = db.query(Project).filter(Project.workspace_id == workspace_id, Project.client_id == client.id).count()
    return _serialize_client(client, project_count)


def delete_client(
    db: Session,
    workspace_id: str,
    client_id: str,
    *,
    actor: str,
    actor_type: str = "user",
) -> None:
    client = get_client(db, workspace_id, client_id)
    active_projects = (
        db.query(Project)
        .filter(Project.workspace_id == workspace_id, Project.client_id == client.id, Project.status != "archived")
        .count()
    )
    if active_projects > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete a client with non-archived projects. Archive or reassign those projects first.",
        )
    name = client.name
    db.delete(client)
    record_activity(
        db,
        workspace_id=workspace_id,
        actor=actor,
        actor_type=actor_type,
        action_type="client.deleted",
        description=f"Deleted client '{name}'",
    )
    db.commit()
