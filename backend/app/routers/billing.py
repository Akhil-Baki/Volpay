from typing import List, Optional
from fastapi import APIRouter, Depends, Header, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.billing import (
    BillingDetailsOut,
    BillingDetailsUpdate,
    CancelSubscriptionRequest,
    CheckoutCreateRequest,
    CheckoutCreateResponse,
    InvoiceOut,
    PaymentTransactionOut,
    PlanOut,
    SubscriptionOut,
    VerifyPaymentRequest,
)
from app.security.auth import AuthContext, get_current_context, require_workspace_admin
from app.services import billing_service

router = APIRouter(prefix="/api/billing", tags=["Billing & Subscriptions"])


@router.get("/plans", response_model=List[PlanOut])
def get_plans():
    return billing_service.get_plans_catalog()


@router.get("/subscription", response_model=SubscriptionOut)
def get_subscription(
    ctx: AuthContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    return billing_service.get_subscription_state(db, ctx.workspace)


@router.put("/details", response_model=BillingDetailsOut)
def update_billing_details(
    payload: BillingDetailsUpdate,
    ctx: AuthContext = Depends(require_workspace_admin),
    db: Session = Depends(get_db),
):
    return billing_service.upsert_billing_details(db, ctx.workspace, payload)


@router.post("/checkout/subscription", response_model=CheckoutCreateResponse)
@router.post("/checkout", response_model=CheckoutCreateResponse, include_in_schema=False)
def create_checkout(
    payload: CheckoutCreateRequest,
    ctx: AuthContext = Depends(require_workspace_admin),
    db: Session = Depends(get_db),
):
    return billing_service.create_checkout(db, ctx.workspace, ctx.user, payload)


@router.post("/verify-subscription", response_model=SubscriptionOut)
@router.post("/verify", response_model=SubscriptionOut, include_in_schema=False)
def verify_payment(
    payload: VerifyPaymentRequest,
    ctx: AuthContext = Depends(require_workspace_admin),
    db: Session = Depends(get_db),
):
    return billing_service.verify_checkout_payment(db, ctx.workspace, ctx.user, payload)


@router.post("/webhook/razorpay")
async def razorpay_webhook(
    request: Request,
    x_razorpay_signature: str = Header(default="", alias="X-Razorpay-Signature"),
    x_razorpay_event_id: Optional[str] = Header(default=None, alias="X-Razorpay-Event-Id"),
    db: Session = Depends(get_db),
):
    raw_body = await request.body()
    return billing_service.process_razorpay_webhook(
        db,
        raw_body=raw_body,
        signature=x_razorpay_signature,
        event_id_header=x_razorpay_event_id,
    )


@router.post("/cancel", response_model=SubscriptionOut)
def cancel_subscription(
    payload: CancelSubscriptionRequest,
    ctx: AuthContext = Depends(require_workspace_admin),
    db: Session = Depends(get_db),
):
    return billing_service.cancel_workspace_subscription(
        db, ctx.workspace, ctx.user, cancel_at_cycle_end=payload.cancel_at_cycle_end
    )


@router.post("/pause", response_model=SubscriptionOut)
def pause_subscription(
    ctx: AuthContext = Depends(require_workspace_admin),
    db: Session = Depends(get_db),
):
    return billing_service.pause_workspace_subscription(db, ctx.workspace, ctx.user)


@router.post("/resume", response_model=SubscriptionOut)
def resume_subscription(
    ctx: AuthContext = Depends(require_workspace_admin),
    db: Session = Depends(get_db),
):
    return billing_service.resume_workspace_subscription(db, ctx.workspace, ctx.user)


@router.get("/history", response_model=List[PaymentTransactionOut])
def payment_history(
    ctx: AuthContext = Depends(require_workspace_admin),
    db: Session = Depends(get_db),
):
    return billing_service.list_payment_history(db, ctx.workspace.id)


@router.get("/invoices", response_model=List[InvoiceOut])
def invoices(
    ctx: AuthContext = Depends(require_workspace_admin),
    db: Session = Depends(get_db),
):
    return billing_service.list_invoices(db, ctx.workspace.id)
