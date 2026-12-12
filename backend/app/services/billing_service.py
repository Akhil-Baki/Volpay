import json
import secrets
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.billing.catalog import (
    PLAN_CATALOG,
    get_plan_spec,
    get_price_spec,
    get_provider_plan_id,
)
from app.billing.razorpay_provider import BillingProvider, get_billing_provider
from app.config import get_settings
from app.models import (
    BillingCustomer,
    Invoice,
    PaymentTransaction,
    Plan,
    PlanPrice,
    Subscription,
    User,
    WebhookEvent,
    Workspace,
)
from app.schemas.billing import (
    BillingDetailsUpdate,
    CheckoutCreateRequest,
    VerifyPaymentRequest,
)
from app.services.activity_service import record_activity
from app.services.entitlement_service import get_workspace_limits_and_usage


def get_plans_catalog() -> List[dict]:
    """Return authoritative subscription plans and INR/USD prices from backend configuration."""
    return [
        {
            "code": plan.code,
            "name": plan.name,
            "tagline": plan.tagline,
            "is_popular": plan.is_popular,
            "cta": plan.cta,
            "max_active_projects": plan.max_active_projects,
            "max_members": plan.max_members,
            "max_clients": plan.max_clients,
            "features": plan.features,
            "prices": [
                {
                    "currency": p.currency,
                    "interval": p.interval,
                    "amount_minor": p.amount_minor,
                    "display_amount": p.display_amount,
                    "annual_savings_percent": p.annual_savings_percent,
                }
                for p in plan.prices
            ],
        }
        for plan in PLAN_CATALOG
    ]


def ensure_workspace_subscription(db: Session, workspace: Workspace) -> Subscription:
    sub = db.query(Subscription).filter(Subscription.workspace_id == workspace.id).first()
    if not sub:
        default_currency = "INR" if (workspace.billing_country or "IN").upper() == "IN" else "USD"
        sub = Subscription(
            workspace_id=workspace.id,
            plan_code="starter",
            status="free",
            currency=default_currency,
            interval="monthly",
            amount_minor=0,
            provider="none",
        )
        db.add(sub)
        db.commit()
        db.refresh(sub)
    return sub


def get_subscription_state(db: Session, workspace: Workspace) -> dict:
    sub = ensure_workspace_subscription(db, workspace)
    spec = get_plan_spec(sub.plan_code)
    price = get_price_spec(sub.plan_code, sub.currency, sub.interval)
    limits, usage = get_workspace_limits_and_usage(db, workspace.id)
    billing_customer = (
        db.query(BillingCustomer).filter(BillingCustomer.workspace_id == workspace.id).first()
    )
    provider = get_billing_provider()
    settings = get_settings()

    return {
        "plan_code": sub.plan_code,
        "plan_name": spec.name,
        "status": sub.status,
        "currency": sub.currency,
        "interval": sub.interval,
        "amount_minor": sub.amount_minor,
        "display_amount": price.display_amount,
        "provider": sub.provider,
        "provider_subscription_id": sub.provider_subscription_id,
        "current_period_start": sub.current_period_start,
        "current_period_end": sub.current_period_end,
        "cancel_at_period_end": sub.cancel_at_period_end,
        "grace_period_ends_at": sub.grace_period_ends_at,
        "limits": limits,
        "usage": usage,
        "billing_details": (
            {
                "name": billing_customer.name,
                "email": billing_customer.email,
                "country": billing_customer.country,
                "address": billing_customer.address,
                "postal_code": billing_customer.postal_code,
                "gstin": billing_customer.gstin,
            }
            if billing_customer
            else None
        ),
        "razorpay_configured": provider.is_configured(),
        "razorpay_environment": settings.effective_razorpay_mode,
    }


def upsert_billing_details(
    db: Session, workspace: Workspace, data: BillingDetailsUpdate
) -> BillingCustomer:
    customer = (
        db.query(BillingCustomer).filter(BillingCustomer.workspace_id == workspace.id).first()
    )
    if not customer:
        customer = BillingCustomer(
            workspace_id=workspace.id,
            provider="razorpay",
            name=data.name.strip(),
            email=str(data.email),
            country=data.country.upper(),
            address=data.address,
            postal_code=data.postal_code,
            gstin=data.gstin,
        )
        db.add(customer)
    else:
        customer.name = data.name.strip()
        customer.email = str(data.email)
        customer.country = data.country.upper()
        customer.address = data.address
        customer.postal_code = data.postal_code
        customer.gstin = data.gstin

    workspace.billing_country = data.country.upper()
    db.commit()
    db.refresh(customer)
    return customer


def _resolve_or_provision_plan_id(
    db: Session,
    provider: BillingProvider,
    *,
    plan_code: str,
    plan_name: str,
    currency: str,
    interval: str,
    amount_minor: int,
) -> str:
    """Resolve provider plan ID from env or DB, provisioning once and caching in DB."""
    env_pid = get_provider_plan_id(plan_code, currency, interval)
    if env_pid:
        return env_pid

    plan_row = db.query(Plan).filter(Plan.code == plan_code).first()
    price_row = None
    if plan_row:
        price_row = (
            db.query(PlanPrice)
            .filter(
                PlanPrice.plan_id == plan_row.id,
                PlanPrice.currency == currency.upper(),
                PlanPrice.interval == interval.lower(),
            )
            .first()
        )
    existing_db_pid = price_row.provider_plan_id if price_row and price_row.provider_plan_id else None

    pid = provider.ensure_plan(
        plan_code=plan_code,
        plan_name=plan_name,
        currency=currency,
        interval=interval,
        amount_minor=amount_minor,
        existing_provider_plan_id=existing_db_pid,
    )
    if price_row and not price_row.provider_plan_id:
        price_row.provider_plan_id = pid
        db.commit()
    return pid


def _create_invoice_record(
    db: Session,
    *,
    workspace_id: str,
    subscription: Subscription,
    amount_minor: int,
    currency: str,
    provider_payment_id: Optional[str],
    status_str: str = "paid",
) -> Invoice:
    settings = get_settings()
    customer = (
        db.query(BillingCustomer).filter(BillingCustomer.workspace_id == workspace_id).first()
    )
    tax_rate = max(0.0, float(settings.billing_default_tax_rate or 0.0))
    subtotal_minor = amount_minor
    tax_minor = round(subtotal_minor * tax_rate)
    total_minor = subtotal_minor + tax_minor
    inv_num = f"CF-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{secrets.token_hex(3).upper()}"

    invoice = Invoice(
        workspace_id=workspace_id,
        subscription_id=subscription.id,
        invoice_number=inv_num,
        plan_code=subscription.plan_code,
        interval=subscription.interval,
        currency=currency,
        subtotal_minor=subtotal_minor,
        tax_rate=tax_rate,
        tax_minor=tax_minor,
        total_minor=total_minor,
        status=status_str,
        billing_name=customer.name if customer else None,
        billing_email=customer.email if customer else None,
        billing_country=customer.country if customer else None,
        billing_address=customer.address if customer else None,
        billing_postal_code=customer.postal_code if customer else None,
        billing_gstin=customer.gstin if customer else None,
        provider_payment_id=provider_payment_id,
    )
    db.add(invoice)
    return invoice


def create_checkout(
    db: Session,
    workspace: Workspace,
    user: User,
    data: CheckoutCreateRequest,
    provider: Optional[BillingProvider] = None,
) -> dict:
    provider = provider or get_billing_provider()
    plan_spec = get_plan_spec(data.plan_code)
    price_spec = get_price_spec(data.plan_code, data.currency, data.interval)

    if data.billing_details:
        upsert_billing_details(db, workspace, data.billing_details)

    provider_plan_id = _resolve_or_provision_plan_id(
        db,
        provider,
        plan_code=data.plan_code,
        plan_name=plan_spec.name,
        currency=data.currency,
        interval=data.interval,
        amount_minor=price_spec.amount_minor,
    )

    sub = ensure_workspace_subscription(db, workspace)

    notes = {
        "workspace_id": workspace.id,
        "plan_code": data.plan_code,
        "interval": data.interval,
        "currency": data.currency,
    }
    rzp_sub = provider.create_subscription(
        plan_code=data.plan_code,
        plan_name=plan_spec.name,
        currency=data.currency,
        interval=data.interval,
        amount_minor=price_spec.amount_minor,
        provider_plan_id=provider_plan_id,
        notes=notes,
    )
    rzp_sub_id = rzp_sub["id"]

    # Record pending subscription; DO NOT unlock paid features until signature verification / webhook confirmation
    sub.plan_code = data.plan_code
    sub.status = "pending"
    sub.currency = data.currency
    sub.interval = data.interval
    sub.amount_minor = price_spec.amount_minor
    sub.provider = provider.name
    sub.provider_subscription_id = rzp_sub_id
    sub.cancel_at_period_end = False
    db.commit()

    settings = get_settings()
    return {
        "provider": provider.name,
        "razorpay_key_id": settings.razorpay_key_id,
        "subscription_id": rzp_sub_id,
        "plan_code": data.plan_code,
        "plan_name": plan_spec.name,
        "interval": data.interval,
        "currency": data.currency,
        "amount_minor": price_spec.amount_minor,
        "display_amount": price_spec.display_amount,
        "allowed_methods": provider.allowed_payment_methods(data.currency),
        "prefill": {"name": user.full_name, "email": user.email},
        "notes": notes,
    }


def verify_checkout_payment(
    db: Session,
    workspace: Workspace,
    user: User,
    data: VerifyPaymentRequest,
    provider: Optional[BillingProvider] = None,
) -> dict:
    provider = provider or get_billing_provider()
    is_valid = provider.verify_subscription_signature(
        payment_id=data.razorpay_payment_id,
        subscription_id=data.razorpay_subscription_id,
        signature=data.razorpay_signature,
    )
    if not is_valid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid Razorpay payment signature. Subscription not activated.",
        )

    sub = (
        db.query(Subscription)
        .filter(
            Subscription.workspace_id == workspace.id,
            Subscription.provider_subscription_id == data.razorpay_subscription_id,
        )
        .first()
    )
    if not sub:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Matching pending subscription not found for this workspace.",
        )

    now = datetime.now(timezone.utc)
    period_days = 365 if sub.interval == "annual" else 30
    sub.status = "active"
    sub.current_period_start = now
    sub.current_period_end = now + timedelta(days=period_days)
    sub.grace_period_ends_at = None

    existing_tx = (
        db.query(PaymentTransaction)
        .filter(PaymentTransaction.provider_payment_id == data.razorpay_payment_id)
        .first()
    )
    if not existing_tx:
        db.add(
            PaymentTransaction(
                workspace_id=workspace.id,
                subscription_id=sub.id,
                provider=provider.name,
                provider_payment_id=data.razorpay_payment_id,
                provider_subscription_id=data.razorpay_subscription_id,
                amount_minor=sub.amount_minor,
                currency=sub.currency,
                status="captured",
            )
        )
        _create_invoice_record(
            db,
            workspace_id=workspace.id,
            subscription=sub,
            amount_minor=sub.amount_minor,
            currency=sub.currency,
            provider_payment_id=data.razorpay_payment_id,
            status_str="paid",
        )

    record_activity(
        db,
        workspace_id=workspace.id,
        actor=user.full_name,
        actor_type="user",
        action_type="billing.subscription_activated",
        description=f"Activated {sub.plan_code.title()} ({sub.interval}) subscription",
    )
    db.commit()
    return get_subscription_state(db, workspace)


def _ts_to_dt(ts: Optional[int]) -> Optional[datetime]:
    if not ts:
        return None
    return datetime.fromtimestamp(int(ts), tz=timezone.utc)


def process_razorpay_webhook(
    db: Session,
    *,
    raw_body: bytes,
    signature: str,
    event_id_header: Optional[str],
    provider: Optional[BillingProvider] = None,
) -> dict:
    provider = provider or get_billing_provider()
    if not provider.verify_webhook_signature(raw_body=raw_body, signature=signature):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid webhook signature.")

    try:
        payload = json.loads(raw_body.decode("utf-8"))
    except Exception:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid JSON payload.")

    event_type = payload.get("event", "unknown")
    event_id = (
        event_id_header
        or payload.get("id")
        or f"{event_type}:{payload.get('created_at', '')}:{secrets.token_hex(8)}"
    )

    existing_event = db.query(WebhookEvent).filter(WebhookEvent.event_id == event_id).first()
    if existing_event:
        return {"status": "duplicate_ignored", "event_id": event_id}

    webhook_record = WebhookEvent(
        provider=provider.name,
        event_id=event_id,
        event_type=event_type,
        payload_json=raw_body.decode("utf-8"),
        status="processed",
        processed_at=datetime.now(timezone.utc),
    )
    db.add(webhook_record)

    payload_obj = payload.get("payload", {})
    sub_entity = (payload_obj.get("subscription") or {}).get("entity") or {}
    pay_entity = (payload_obj.get("payment") or {}).get("entity") or {}
    refund_entity = (payload_obj.get("refund") or {}).get("entity") or {}

    rzp_sub_id = sub_entity.get("id") or pay_entity.get("subscription_id")
    sub = (
        db.query(Subscription).filter(Subscription.provider_subscription_id == rzp_sub_id).first()
        if rzp_sub_id
        else None
    )

    lookup_pay_id = refund_entity.get("payment_id") or pay_entity.get("id")
    if not sub and lookup_pay_id:
        tx = (
            db.query(PaymentTransaction)
            .filter(PaymentTransaction.provider_payment_id == lookup_pay_id)
            .first()
        )
        if tx and tx.subscription_id:
            sub = db.query(Subscription).filter(Subscription.id == tx.subscription_id).first()

    if not sub:
        notes = sub_entity.get("notes") or pay_entity.get("notes") or {}
        wid = notes.get("workspace_id") if isinstance(notes, dict) else None
        if wid:
            sub = db.query(Subscription).filter(Subscription.workspace_id == wid).first()
            if sub and rzp_sub_id:
                sub.provider_subscription_id = rzp_sub_id

    if not sub:
        webhook_record.status = "ignored"
        db.commit()
        return {"status": "ignored_unknown_subscription", "event_id": event_id}

    settings = get_settings()
    now = datetime.now(timezone.utc)

    if sub_entity.get("current_start"):
        sub.current_period_start = _ts_to_dt(sub_entity["current_start"])
    if sub_entity.get("current_end"):
        sub.current_period_end = _ts_to_dt(sub_entity["current_end"])

    if event_type == "subscription.authenticated":
        if sub.status in {"free", "pending"}:
            sub.status = "authenticated"
    elif event_type in {"subscription.activated", "subscription.charged", "subscription.resumed"}:
        sub.status = "active"
        sub.grace_period_ends_at = None
        if event_type == "subscription.resumed":
            sub.cancel_at_period_end = False
        if not sub.current_period_end:
            sub.current_period_end = now + timedelta(days=365 if sub.interval == "annual" else 30)
    elif event_type == "subscription.pending":
        sub.status = "past_due"
        if not sub.grace_period_ends_at:
            sub.grace_period_ends_at = now + timedelta(days=settings.billing_grace_period_days)
    elif event_type == "subscription.halted":
        sub.status = "halted"
    elif event_type == "subscription.cancelled":
        sub.status = "cancelled"
        sub.cancel_at_period_end = True
    elif event_type == "subscription.paused":
        sub.status = "paused"
    elif event_type == "subscription.completed":
        sub.status = "expired"
    elif event_type == "subscription.updated":
        rzp_status = sub_entity.get("status")
        status_map = {
            "authenticated": "authenticated",
            "active": "active",
            "pending": "past_due",
            "halted": "halted",
            "cancelled": "cancelled",
            "paused": "paused",
            "completed": "expired",
            "expired": "expired",
        }
        if rzp_status in status_map:
            sub.status = status_map[rzp_status]

    # Handle payment refunds
    if event_type in {"refund.created", "refund.processed", "payment.refunded"}:
        pay_id = refund_entity.get("payment_id") or pay_entity.get("id")
        if pay_id:
            tx = db.query(PaymentTransaction).filter(PaymentTransaction.provider_payment_id == pay_id).first()
            if tx:
                tx.status = "refunded"
            inv = db.query(Invoice).filter(Invoice.provider_payment_id == pay_id).first()
            if inv:
                inv.status = "refunded"

    if pay_entity and pay_entity.get("id") and event_type not in {"refund.created", "refund.processed", "payment.refunded"}:
        pay_id = pay_entity["id"]
        pay_status = (
            "captured"
            if event_type in {"payment.captured", "subscription.charged"}
            else ("failed" if event_type == "payment.failed" else pay_entity.get("status", "authorized"))
        )
        tx = db.query(PaymentTransaction).filter(PaymentTransaction.provider_payment_id == pay_id).first()
        orig_currency = (pay_entity.get("currency") or sub.currency).upper()
        orig_amount = int(pay_entity.get("amount") or sub.amount_minor)
        settlement_amount = pay_entity.get("base_amount")
        settlement_currency = "INR" if settlement_amount is not None else None

        if not tx:
            db.add(
                PaymentTransaction(
                    workspace_id=sub.workspace_id,
                    subscription_id=sub.id,
                    provider=provider.name,
                    provider_payment_id=pay_id,
                    provider_subscription_id=rzp_sub_id,
                    amount_minor=orig_amount,
                    currency=orig_currency,
                    settlement_amount_minor=int(settlement_amount) if settlement_amount is not None else None,
                    settlement_currency=settlement_currency,
                    status=pay_status,
                    method=pay_entity.get("method"),
                    failure_reason=pay_entity.get("error_description"),
                )
            )
            if pay_status == "captured":
                _create_invoice_record(
                    db,
                    workspace_id=sub.workspace_id,
                    subscription=sub,
                    amount_minor=orig_amount,
                    currency=orig_currency,
                    provider_payment_id=pay_id,
                    status_str="paid",
                )
        else:
            tx.status = pay_status
            if settlement_amount is not None:
                tx.settlement_amount_minor = int(settlement_amount)
                tx.settlement_currency = settlement_currency
            if pay_entity.get("error_description"):
                tx.failure_reason = pay_entity.get("error_description")

        if event_type == "payment.failed":
            sub.status = "past_due"
            if not sub.grace_period_ends_at:
                sub.grace_period_ends_at = now + timedelta(days=settings.billing_grace_period_days)

    record_activity(
        db,
        workspace_id=sub.workspace_id,
        actor="Razorpay",
        actor_type="system",
        action_type=f"billing.{event_type}",
        description=f"Processed billing event: {event_type} (status: {sub.status})",
    )
    db.commit()
    return {"status": "processed", "event_id": event_id, "subscription_status": sub.status}


def cancel_workspace_subscription(
    db: Session,
    workspace: Workspace,
    user: User,
    *,
    cancel_at_cycle_end: bool = True,
    provider: Optional[BillingProvider] = None,
) -> dict:
    sub = ensure_workspace_subscription(db, workspace)
    if sub.plan_code == "starter" or sub.status == "free":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Workspace is already on the free Starter plan.",
        )

    provider = provider or get_billing_provider()
    if sub.provider_subscription_id and provider.is_configured():
        try:
            provider.cancel_subscription(sub.provider_subscription_id, cancel_at_cycle_end=cancel_at_cycle_end)
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Failed to cancel subscription with Razorpay: {exc}",
            )

    sub.cancel_at_period_end = cancel_at_cycle_end
    sub.status = "cancelled"
    if not cancel_at_cycle_end:
        sub.current_period_end = datetime.now(timezone.utc)

    record_activity(
        db,
        workspace_id=workspace.id,
        actor=user.full_name,
        actor_type="user",
        action_type="billing.subscription_cancelled",
        description="Scheduled subscription cancellation at end of billing period"
        if cancel_at_cycle_end
        else "Cancelled subscription immediately",
    )
    db.commit()
    return get_subscription_state(db, workspace)


def pause_workspace_subscription(
    db: Session,
    workspace: Workspace,
    user: User,
    provider: Optional[BillingProvider] = None,
) -> dict:
    sub = ensure_workspace_subscription(db, workspace)
    if sub.status != "active":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only active subscriptions can be paused.")
    provider = provider or get_billing_provider()
    if sub.provider_subscription_id and provider.is_configured():
        try:
            provider.pause_subscription(sub.provider_subscription_id)
        except Exception as exc:
            raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=f"Razorpay pause failed: {exc}")
    sub.status = "paused"
    record_activity(
        db,
        workspace_id=workspace.id,
        actor=user.full_name,
        actor_type="user",
        action_type="billing.subscription_paused",
        description="Paused workspace subscription",
    )
    db.commit()
    return get_subscription_state(db, workspace)


def resume_workspace_subscription(
    db: Session,
    workspace: Workspace,
    user: User,
    provider: Optional[BillingProvider] = None,
) -> dict:
    sub = ensure_workspace_subscription(db, workspace)
    if sub.status != "paused":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only paused subscriptions can be resumed.")
    provider = provider or get_billing_provider()
    if sub.provider_subscription_id and provider.is_configured():
        try:
            provider.resume_subscription(sub.provider_subscription_id)
        except Exception as exc:
            raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=f"Razorpay resume failed: {exc}")
    sub.status = "active"
    record_activity(
        db,
        workspace_id=workspace.id,
        actor=user.full_name,
        actor_type="user",
        action_type="billing.subscription_resumed",
        description="Resumed workspace subscription",
    )
    db.commit()
    return get_subscription_state(db, workspace)


def list_payment_history(db: Session, workspace_id: str) -> List[PaymentTransaction]:
    return (
        db.query(PaymentTransaction)
        .filter(PaymentTransaction.workspace_id == workspace_id)
        .order_by(PaymentTransaction.created_at.desc())
        .all()
    )


def list_invoices(db: Session, workspace_id: str) -> List[Invoice]:
    return (
        db.query(Invoice)
        .filter(Invoice.workspace_id == workspace_id)
        .order_by(Invoice.issued_at.desc())
        .all()
    )
