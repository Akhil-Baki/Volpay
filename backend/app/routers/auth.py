import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import McpApiToken, PasswordResetToken, Subscription, User, Workspace, WorkspaceMembership
from app.schemas.auth import (
    AuthResponse,
    ForgotPasswordRequest,
    LoginRequest,
    McpTokenCreatedOut,
    McpTokenCreateRequest,
    McpTokenOut,
    ProfileOnboardingRequest,
    RegisterRequest,
    ResetPasswordRequest,
    UserOut,
    WorkspaceOnboardingRequest,
    WorkspaceOut,
    WorkspaceUpdateRequest,
)
from app.security.auth import (
    AuthContext,
    clear_auth_cookies,
    create_access_token,
    generate_secure_token,
    get_current_context,
    get_current_user,
    hash_password,
    hash_token,
    set_auth_cookies,
    verify_password,
)
from app.security.rate_limit import auth_rate_limiter, client_ip
from app.services.activity_service import record_activity

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


def _slugify(name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "workspace"
    return f"{base}-{secrets.token_hex(3)}"


def _workspace_out(workspace: Workspace | None, membership: WorkspaceMembership | None) -> WorkspaceOut | None:
    if not workspace:
        return None
    return WorkspaceOut(
        id=workspace.id,
        name=workspace.name,
        slug=workspace.slug,
        business_type=workspace.business_type,
        website=workspace.website,
        billing_country=workspace.billing_country,
        role=membership.role if membership else "owner",
        created_at=workspace.created_at,
    )


def _get_user_primary_workspace(db: Session, user: User) -> tuple[Workspace | None, WorkspaceMembership | None]:
    membership = (
        db.query(WorkspaceMembership)
        .filter(WorkspaceMembership.user_id == user.id)
        .order_by(WorkspaceMembership.created_at.asc())
        .first()
    )
    if not membership:
        return None, None
    workspace = db.query(Workspace).filter(Workspace.id == membership.workspace_id).first()
    return workspace, membership


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    auth_rate_limiter.check(f"register:{client_ip(request)}")
    email = payload.email.strip().lower()
    existing = db.query(User).filter(User.email == email).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists.")

    user = User(
        email=email,
        hashed_password=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        onboarding_completed=False,
        onboarding_step=2,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    access_token = create_access_token(user.id)
    csrf_token = set_auth_cookies(response, access_token)
    return AuthResponse(
        user=UserOut.model_validate(user),
        workspace=None,
        access_token=access_token,
        csrf_token=csrf_token,
    )


@router.post("/login", response_model=AuthResponse)
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    auth_rate_limiter.check(f"login:{client_ip(request)}")
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="This account has been deactivated.")

    workspace, membership = _get_user_primary_workspace(db, user)
    access_token = create_access_token(user.id, workspace.id if workspace else None)
    csrf_token = set_auth_cookies(response, access_token)
    return AuthResponse(
        user=UserOut.model_validate(user),
        workspace=_workspace_out(workspace, membership),
        access_token=access_token,
        csrf_token=csrf_token,
    )


@router.post("/logout")
def logout(response: Response):
    clear_auth_cookies(response)
    return {"status": "logged_out"}


@router.get("/me")
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    workspace, membership = _get_user_primary_workspace(db, user)
    return {
        "user": UserOut.model_validate(user),
        "workspace": _workspace_out(workspace, membership),
    }


@router.post("/onboarding/workspace", response_model=AuthResponse)
def onboarding_workspace(
    payload: WorkspaceOnboardingRequest,
    response: Response,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    workspace, membership = _get_user_primary_workspace(db, user)
    country = payload.billing_country.upper()
    if workspace:
        workspace.name = payload.workspace_name.strip()
        workspace.business_type = payload.business_type.strip()
        workspace.website = payload.website.strip() if payload.website else None
        workspace.billing_country = country
    else:
        workspace = Workspace(
            name=payload.workspace_name.strip(),
            slug=_slugify(payload.workspace_name),
            business_type=payload.business_type.strip(),
            website=payload.website.strip() if payload.website else None,
            billing_country=country,
            owner_id=user.id,
        )
        db.add(workspace)
        db.flush()

        membership = WorkspaceMembership(
            workspace_id=workspace.id,
            user_id=user.id,
            role="owner",
        )
        db.add(membership)

        sub = Subscription(
            workspace_id=workspace.id,
            plan_code="starter",
            status="free",
            currency="INR" if country == "IN" else "USD",
            interval="monthly",
            amount_minor=0,
            provider="none",
        )
        db.add(sub)

        record_activity(
            db,
            workspace_id=workspace.id,
            actor=user.full_name,
            actor_type="user",
            action_type="workspace.created",
            description=f"Created workspace '{workspace.name}'",
        )

    if user.onboarding_step < 3:
        user.onboarding_step = 3
    db.commit()
    db.refresh(user)
    db.refresh(workspace)

    access_token = create_access_token(user.id, workspace.id)
    csrf_token = set_auth_cookies(response, access_token)
    return AuthResponse(
        user=UserOut.model_validate(user),
        workspace=_workspace_out(workspace, membership),
        access_token=access_token,
        csrf_token=csrf_token,
    )


@router.post("/onboarding/profile")
def onboarding_profile(
    payload: ProfileOnboardingRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user.full_name = payload.full_name.strip()
    user.job_title = payload.job_title.strip() if payload.job_title else None
    user.avatar_url = payload.avatar_url.strip() if payload.avatar_url else None
    if payload.complete_onboarding:
        user.onboarding_completed = True
        user.onboarding_step = 4
    db.commit()
    db.refresh(user)
    workspace, membership = _get_user_primary_workspace(db, user)
    return {
        "user": UserOut.model_validate(user),
        "workspace": _workspace_out(workspace, membership),
    }


@router.patch("/workspace", response_model=WorkspaceOut)
def update_workspace(
    payload: WorkspaceUpdateRequest,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if field == "billing_country" and value:
            value = value.upper()
        setattr(ctx.workspace, field, value)
    db.commit()
    db.refresh(ctx.workspace)
    return _workspace_out(ctx.workspace, ctx.membership)


@router.post("/forgot-password")
def forgot_password(
    payload: ForgotPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    auth_rate_limiter.check(f"forgot:{client_ip(request)}")
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    reset_token_for_dev = None
    if user:
        raw_token = generate_secure_token(32)
        reset_record = PasswordResetToken(
            user_id=user.id,
            token_hash=hash_token(raw_token),
            expires_at=datetime.now(timezone.utc) + timedelta(hours=1),
        )
        db.add(reset_record)
        db.commit()
        if not get_settings().is_production:
            reset_token_for_dev = raw_token

    resp = {
        "status": "ok",
        "message": "If an account exists for that email, password reset instructions have been issued.",
    }
    if reset_token_for_dev:
        resp["dev_reset_token"] = reset_token_for_dev
    return resp


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    token_digest = hash_token(payload.token.strip())
    record = (
        db.query(PasswordResetToken)
        .filter(PasswordResetToken.token_hash == token_digest, PasswordResetToken.used_at.is_(None))
        .first()
    )
    if not record:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or already used reset token.")

    now = datetime.now(timezone.utc)
    expires_at = record.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < now:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Reset token has expired.")

    user = db.query(User).filter(User.id == record.user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    user.hashed_password = hash_password(payload.new_password)
    record.used_at = now
    db.commit()
    return {"status": "password_reset"}


# --- Per-user revocable MCP API tokens (for Claude Remote MCP connector) ---

@router.get("/mcp-tokens", response_model=List[McpTokenOut])
def list_mcp_tokens(ctx: AuthContext = Depends(get_current_context), db: Session = Depends(get_db)):
    return (
        db.query(McpApiToken)
        .filter(
            McpApiToken.user_id == ctx.user.id,
            McpApiToken.workspace_id == ctx.workspace.id,
            McpApiToken.revoked_at.is_(None),
        )
        .order_by(McpApiToken.created_at.desc())
        .all()
    )


@router.post("/mcp-tokens", response_model=McpTokenCreatedOut, status_code=status.HTTP_201_CREATED)
def create_mcp_token(
    payload: McpTokenCreateRequest,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    raw_token = f"cf_mcp_{generate_secure_token(32)}"
    token = McpApiToken(
        user_id=ctx.user.id,
        workspace_id=ctx.workspace.id,
        name=payload.name.strip(),
        token_prefix=raw_token[:16] + "...",
        token_hash=hash_token(raw_token),
    )
    db.add(token)
    record_activity(
        db,
        workspace_id=ctx.workspace.id,
        actor=ctx.user.full_name,
        actor_type="user",
        action_type="mcp.token_created",
        description=f"Generated Claude MCP access token '{token.name}'",
    )
    db.commit()
    db.refresh(token)

    settings = get_settings()
    mcp_url = f"{settings.public_app_url.rstrip('/')}/mcp"
    return McpTokenCreatedOut(
        id=token.id,
        name=token.name,
        token_prefix=token.token_prefix,
        last_used_at=token.last_used_at,
        revoked_at=token.revoked_at,
        created_at=token.created_at,
        token=raw_token,
        mcp_url=mcp_url,
    )


@router.delete("/mcp-tokens/{token_id}", status_code=status.HTTP_204_NO_CONTENT)
def revoke_mcp_token(
    token_id: str,
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    token = (
        db.query(McpApiToken)
        .filter(
            McpApiToken.id == token_id,
            McpApiToken.user_id == ctx.user.id,
            McpApiToken.workspace_id == ctx.workspace.id,
        )
        .first()
    )
    if not token:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="MCP token not found.")
    token.revoked_at = datetime.now(timezone.utc)
    record_activity(
        db,
        workspace_id=ctx.workspace.id,
        actor=ctx.user.full_name,
        actor_type="user",
        action_type="mcp.token_revoked",
        description=f"Revoked Claude MCP access token '{token.name}'",
    )
    db.commit()
    return None
