from datetime import datetime, timezone
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.billing.catalog import PlanSpec, get_plan_spec
from app.models import Client, Project, Subscription, WorkspaceMembership

ACTIVE_PROJECT_STATUSES = ("planning", "active", "on_hold")


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def get_effective_plan(db: Session, workspace_id: str) -> PlanSpec:
    """
    Determine the workspace's effective subscription plan.
    Paid entitlements apply when subscription is active/authenticated, cancelled with remaining paid period,
    or past_due within the configured grace period. Otherwise falls back to Starter without deleting data.
    """
    sub = db.query(Subscription).filter(Subscription.workspace_id == workspace_id).first()
    if not sub or sub.plan_code == "starter":
        return get_plan_spec("starter")

    now = datetime.now(timezone.utc)
    if sub.status in {"active", "authenticated"}:
        return get_plan_spec(sub.plan_code)

    if sub.status == "cancelled" and sub.current_period_end and _as_utc(sub.current_period_end) > now:
        return get_plan_spec(sub.plan_code)

    if sub.status == "past_due" and sub.grace_period_ends_at and _as_utc(sub.grace_period_ends_at) > now:
        return get_plan_spec(sub.plan_code)

    return get_plan_spec("starter")


def get_workspace_usage(db: Session, workspace_id: str) -> dict:
    active_projects = (
        db.query(Project)
        .filter(Project.workspace_id == workspace_id, Project.status.in_(ACTIVE_PROJECT_STATUSES))
        .count()
    )
    clients = db.query(Client).filter(Client.workspace_id == workspace_id).count()
    members = db.query(WorkspaceMembership).filter(WorkspaceMembership.workspace_id == workspace_id).count()
    return {
        "active_projects": active_projects,
        "clients": clients,
        "members": members,
    }


def get_workspace_limits_and_usage(db: Session, workspace_id: str) -> tuple[dict, dict]:
    plan = get_effective_plan(db, workspace_id)
    limits = {
        "plan_code": plan.code,
        "max_active_projects": plan.max_active_projects,
        "max_members": plan.max_members,
        "max_clients": plan.max_clients,
    }
    usage = get_workspace_usage(db, workspace_id)
    return limits, usage


def enforce_project_limit(db: Session, workspace_id: str) -> None:
    plan = get_effective_plan(db, workspace_id)
    active_count = (
        db.query(Project)
        .filter(Project.workspace_id == workspace_id, Project.status.in_(ACTIVE_PROJECT_STATUSES))
        .count()
    )
    if active_count >= plan.max_active_projects:
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail=(
                f"Active project limit reached ({active_count}/{plan.max_active_projects}) on the "
                f"{plan.name} plan. Archive/complete a project or upgrade your subscription."
            ),
        )


def enforce_client_limit(db: Session, workspace_id: str) -> None:
    plan = get_effective_plan(db, workspace_id)
    if plan.max_clients is None:
        return
    client_count = db.query(Client).filter(Client.workspace_id == workspace_id).count()
    if client_count >= plan.max_clients:
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail=(
                f"Client limit reached ({client_count}/{plan.max_clients}) on the "
                f"{plan.name} plan. Upgrade to Solo or Studio for unlimited clients."
            ),
        )


def enforce_member_limit(db: Session, workspace_id: str) -> None:
    plan = get_effective_plan(db, workspace_id)
    member_count = db.query(WorkspaceMembership).filter(WorkspaceMembership.workspace_id == workspace_id).count()
    if member_count >= plan.max_members:
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail=(
                f"Workspace seat limit reached ({member_count}/{plan.max_members}) on the "
                f"{plan.name} plan. Upgrade your subscription to add more members."
            ),
        )
