import hashlib
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Optional

import bcrypt
import jwt
from fastapi import Cookie, Depends, Header, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import User, Workspace, WorkspaceMembership

settings = get_settings()
JWT_ALGORITHM = "HS256"


def hash_password(password: str) -> str:
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(password: str, hashed_password: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), hashed_password.encode("utf-8"))
    except ValueError:
        return False


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def generate_secure_token(nbytes: int = 32) -> str:
    return secrets.token_urlsafe(nbytes)


def create_access_token(user_id: str, workspace_id: Optional[str] = None) -> str:
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=settings.access_token_expire_minutes)
    payload = {
        "sub": user_id,
        "wid": workspace_id,
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }
    return jwt.encode(payload, settings.secret_key, algorithm=JWT_ALGORITHM)


def decode_access_token(token: str) -> dict:
    try:
        return jwt.decode(token, settings.secret_key, algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired. Please sign in again.")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid authentication credentials.")


def set_auth_cookies(response: Response, access_token: str) -> str:
    csrf_token = secrets.token_urlsafe(24)
    cookie_kwargs = {
        "httponly": True,
        "secure": settings.is_production,
        "samesite": "lax",
        "max_age": settings.access_token_expire_minutes * 60,
        "path": "/",
    }
    response.set_cookie(key=settings.cookie_name, value=access_token, **cookie_kwargs)
    response.set_cookie(
        key=settings.csrf_cookie_name,
        value=csrf_token,
        httponly=False,
        secure=settings.is_production,
        samesite="lax",
        max_age=settings.access_token_expire_minutes * 60,
        path="/",
    )
    return csrf_token


def clear_auth_cookies(response: Response) -> None:
    response.delete_cookie(key=settings.cookie_name, path="/")
    response.delete_cookie(key=settings.csrf_cookie_name, path="/")


@dataclass
class AuthContext:
    user: User
    workspace: Optional[Workspace]
    membership: Optional[WorkspaceMembership]


def _extract_token(
    request: Request,
    authorization: Optional[str] = Header(default=None),
    cf_session: Optional[str] = Cookie(default=None),
) -> tuple[str, bool]:
    if authorization and authorization.lower().startswith("bearer "):
        return authorization.split(" ", 1)[1].strip(), False
    if cf_session:
        return cf_session, True
    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")


def get_current_user(
    request: Request,
    db: Session = Depends(get_db),
    authorization: Optional[str] = Header(default=None),
    cf_session: Optional[str] = Cookie(default=None),
    cf_csrf: Optional[str] = Cookie(default=None),
    x_csrf_token: Optional[str] = Header(default=None, alias="X-CSRF-Token"),
) -> User:
    token, via_cookie = _extract_token(request, authorization, cf_session)

    # CSRF double-submit check for cookie-authenticated mutations
    if via_cookie and request.method in {"POST", "PUT", "PATCH", "DELETE"}:
        if cf_csrf and x_csrf_token and not secrets.compare_digest(cf_csrf, x_csrf_token):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="CSRF token mismatch.")

    payload = decode_access_token(token)
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token payload.")

    user = db.query(User).filter(User.id == user_id, User.is_active == True).first()  # noqa: E712
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found or inactive.")
    return user


def get_current_context(
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    authorization: Optional[str] = Header(default=None),
    cf_session: Optional[str] = Cookie(default=None),
) -> AuthContext:
    token, _ = _extract_token(request, authorization, cf_session)
    payload = decode_access_token(token)
    preferred_wid = payload.get("wid")

    membership = None
    if preferred_wid:
        membership = (
            db.query(WorkspaceMembership)
            .filter(WorkspaceMembership.user_id == user.id, WorkspaceMembership.workspace_id == preferred_wid)
            .first()
        )
    if not membership:
        membership = (
            db.query(WorkspaceMembership)
            .filter(WorkspaceMembership.user_id == user.id)
            .order_by(WorkspaceMembership.created_at.asc())
            .first()
        )

    if not membership:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No workspace found. Please complete workspace setup first.",
        )

    workspace = db.query(Workspace).filter(Workspace.id == membership.workspace_id).first()
    if not workspace:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found.")

    return AuthContext(user=user, workspace=workspace, membership=membership)


def require_workspace_admin(ctx: AuthContext = Depends(get_current_context)) -> AuthContext:
    if not ctx.membership or ctx.membership.role not in {"owner", "admin"}:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Workspace admin permissions required.")
    return ctx
