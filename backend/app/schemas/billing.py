from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, EmailStr, Field


class PlanPriceOut(BaseModel):
    currency: str
    interval: str
    amount_minor: int
    display_amount: str
    annual_savings_percent: Optional[int] = None


class PlanOut(BaseModel):
    code: str
    name: str
    tagline: str
    is_popular: bool
    cta: str
    max_active_projects: int
    max_members: int
    max_clients: Optional[int] = None
    features: List[str]
    prices: List[PlanPriceOut]


class BillingDetailsUpdate(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    country: str = Field(min_length=2, max_length=2)
    address: Optional[str] = Field(default=None, max_length=500)
    postal_code: Optional[str] = Field(default=None, max_length=32)
    gstin: Optional[str] = Field(default=None, max_length=32)


class BillingDetailsOut(BaseModel):
    name: str
    email: str
    country: str
    address: Optional[str] = None
    postal_code: Optional[str] = None
    gstin: Optional[str] = None

    model_config = {"from_attributes": True}


class SubscriptionOut(BaseModel):
    plan_code: str
    plan_name: str
    status: str
    currency: str
    interval: str
    amount_minor: int
    display_amount: str
    provider: str
    provider_subscription_id: Optional[str] = None
    current_period_start: Optional[datetime] = None
    current_period_end: Optional[datetime] = None
    cancel_at_period_end: bool
    grace_period_ends_at: Optional[datetime] = None
    limits: dict
    usage: dict
    billing_details: Optional[BillingDetailsOut] = None
    razorpay_configured: bool
    razorpay_environment: str


class CheckoutCreateRequest(BaseModel):
    plan_code: Literal["solo", "studio"]
    interval: Literal["monthly", "annual"]
    currency: Literal["INR", "USD"]
    billing_details: Optional[BillingDetailsUpdate] = None


class CheckoutCreateResponse(BaseModel):
    provider: str
    razorpay_key_id: str
    subscription_id: str
    plan_code: str
    plan_name: str
    interval: str
    currency: str
    amount_minor: int
    display_amount: str
    allowed_methods: List[str]
    prefill: dict
    notes: dict


class VerifyPaymentRequest(BaseModel):
    razorpay_payment_id: str
    razorpay_subscription_id: str
    razorpay_signature: str


class CancelSubscriptionRequest(BaseModel):
    cancel_at_cycle_end: bool = True


class PaymentTransactionOut(BaseModel):
    id: str
    provider: str
    provider_payment_id: Optional[str] = None
    amount_minor: int
    currency: str
    settlement_amount_minor: Optional[int] = None
    settlement_currency: Optional[str] = None
    status: str
    method: Optional[str] = None
    failure_reason: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class InvoiceOut(BaseModel):
    id: str
    invoice_number: str
    plan_code: str
    interval: str
    currency: str
    subtotal_minor: int
    tax_rate: float
    tax_minor: int
    total_minor: int
    status: str
    billing_name: Optional[str] = None
    billing_email: Optional[str] = None
    billing_country: Optional[str] = None
    billing_address: Optional[str] = None
    billing_postal_code: Optional[str] = None
    billing_gstin: Optional[str] = None
    provider_payment_id: Optional[str] = None
    issued_at: datetime

    model_config = {"from_attributes": True}
