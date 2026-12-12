from typing import List, Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.project import ClientCreate, ClientOut, ClientUpdate
from app.security.auth import AuthContext, get_current_context
from app.services import client_service

router = APIRouter(prefix="/api/clients", tags=["Clients"])


@router.get("", response_model=List[ClientOut])
def list_clients(
    search: Optional[str] = Query(default=None),
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    return client_service.list_clients(db, ctx.workspace.id, search=search)


@router.post("", response_model=ClientOut, status_code=status.HTTP_201_CREATED)
def create_client(
    payload: ClientCreate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    return client_service.create_client(
        db, ctx.workspace.id, payload, actor=ctx.user.full_name, actor_type="user"
    )


@router.patch("/{client_id}", response_model=ClientOut)
def update_client(
    client_id: str,
    payload: ClientUpdate,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    return client_service.update_client(
        db, ctx.workspace.id, client_id, payload, actor=ctx.user.full_name, actor_type="user"
    )


@router.delete("/{client_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_client(
    client_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    client_service.delete_client(
        db, ctx.workspace.id, client_id, actor=ctx.user.full_name, actor_type="user"
    )
    return None
