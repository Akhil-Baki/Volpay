from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import relationship

from app.database import Base
from app.models.user import new_uuid, utcnow


class Plan(Base):
    __tablename__ = "plans"

    id = Column(String(36), primary_key=True, default=new_uuid)
    code = Column(String(32), unique=True, index=True, nullable=False)  # starter | solo | studio
    name = Column(String(64), nullable=False)
    tagline = Column(String(255), nullable=False)
    is_popular = Column(Boolean, default=False, nullable=False)
    max_active_projects = Column(Integer, nullable=False)
    max_members = Column(Integer, nullable=False)
    max_clients = Column(Integer, nullable=True)  # None = unlimited
    features_json = Column(Text, nullable=False)
    sort_order = Column(Integer, default=0, nullable=False)

    prices = relationship("PlanPrice", back_populates="plan", cascade="all, delete-orphan")


class PlanPrice(Base):
    __tablename__ = "plan_prices"
    __table_args__ = (UniqueConstraint("plan_id", "currency", "interval", name="uq_plan_currency_interval"),)

    id = Column(String(36), primary_key=True, default=new_uuid)
    plan_id = Column(String(36), ForeignKey("plans.id", ondelete="CASCADE"), nullable=False, index=True)
    currency = Column(String(8), nullable=False)  # INR | USD
    interval = Column(String(16), nullable=False)  # monthly | annual
    amount_minor = Column(Integer, nullable=False)  # paise or cents
    display_amount = Column(String(32), nullable=False)
    provider_plan_id = Column(String(128), nullable=True)

    plan = relationship("Plan", back_populates="prices")


class BillingCustomer(Base):
    __tablename__ = "billing_customers"

    id = Column(String(36), primary_key=True, default=new_uuid)
    workspace_id = Column(String(36), ForeignKey("workspaces.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    provider = Column(String(32), default="razorpay", nullable=False)
    provider_customer_id = Column(String(128), nullable=True, index=True)
    name = Column(String(160), nullable=False)
    email = Column(String(255), nullable=False)
    country = Column(String(2), default="IN", nullable=False)
    address = Column(Text, nullable=True)
    postal_code = Column(String(32), nullable=True)
    gstin = Column(String(32), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    workspace = relationship("Workspace", back_populates="billing_customer")


class Subscription(Base):
    __tablename__ = "subscriptions"

    id = Column(String(36), primary_key=True, default=new_uuid)
    workspace_id = Column(String(36), ForeignKey("workspaces.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    plan_code = Column(String(32), default="starter", nullable=False)
    status = Column(String(32), default="free", nullable=False, index=True)  # free | pending | active | past_due | halted | cancelled | paused | expired
    currency = Column(String(8), default="INR", nullable=False)
    interval = Column(String(16), default="monthly", nullable=False)
    amount_minor = Column(Integer, default=0, nullable=False)
    provider = Column(String(32), default="none", nullable=False)
    provider_subscription_id = Column(String(128), unique=True, nullable=True, index=True)
    current_period_start = Column(DateTime(timezone=True), nullable=True)
    current_period_end = Column(DateTime(timezone=True), nullable=True)
    cancel_at_period_end = Column(Boolean, default=False, nullable=False)
    grace_period_ends_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    workspace = relationship("Workspace", back_populates="subscription")


class PaymentTransaction(Base):
    __tablename__ = "payment_transactions"

    id = Column(String(36), primary_key=True, default=new_uuid)
    workspace_id = Column(String(36), ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False, index=True)
    subscription_id = Column(String(36), ForeignKey("subscriptions.id", ondelete="SET NULL"), nullable=True, index=True)
    provider = Column(String(32), default="razorpay", nullable=False)
    provider_payment_id = Column(String(128), unique=True, nullable=True, index=True)
    provider_subscription_id = Column(String(128), nullable=True, index=True)
    amount_minor = Column(Integer, nullable=False)
    currency = Column(String(8), nullable=False)
    settlement_amount_minor = Column(Integer, nullable=True)
    settlement_currency = Column(String(8), nullable=True)
    status = Column(String(32), nullable=False)  # authorized | captured | failed | refunded
    method = Column(String(64), nullable=True)
    failure_reason = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class WebhookEvent(Base):
    __tablename__ = "webhook_events"

    id = Column(String(36), primary_key=True, default=new_uuid)
    provider = Column(String(32), default="razorpay", nullable=False)
    event_id = Column(String(160), unique=True, index=True, nullable=False)
    event_type = Column(String(80), nullable=False)
    payload_json = Column(Text, nullable=False)
    status = Column(String(32), default="processed", nullable=False)  # processed | ignored | failed
    error_message = Column(Text, nullable=True)
    received_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    processed_at = Column(DateTime(timezone=True), nullable=True)


class Invoice(Base):
    __tablename__ = "invoices"

    id = Column(String(36), primary_key=True, default=new_uuid)
    workspace_id = Column(String(36), ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False, index=True)
    subscription_id = Column(String(36), ForeignKey("subscriptions.id", ondelete="SET NULL"), nullable=True)
    invoice_number = Column(String(64), unique=True, index=True, nullable=False)
    plan_code = Column(String(32), nullable=False)
    interval = Column(String(16), nullable=False)
    currency = Column(String(8), nullable=False)
    subtotal_minor = Column(Integer, nullable=False)
    tax_rate = Column(Float, default=0.0, nullable=False)
    tax_minor = Column(Integer, default=0, nullable=False)
    total_minor = Column(Integer, nullable=False)
    status = Column(String(32), default="paid", nullable=False)  # paid | open | void | refunded
    billing_name = Column(String(160), nullable=True)
    billing_email = Column(String(255), nullable=True)
    billing_country = Column(String(2), nullable=True)
    billing_address = Column(Text, nullable=True)
    billing_postal_code = Column(String(32), nullable=True)
    billing_gstin = Column(String(32), nullable=True)
    provider_payment_id = Column(String(128), nullable=True)
    issued_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
