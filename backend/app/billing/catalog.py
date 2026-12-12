import json
from dataclasses import dataclass
from typing import Dict, List, Optional

from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Plan, PlanPrice


@dataclass(frozen=True)
class PriceSpec:
    currency: str
    interval: str
    amount_minor: int
    display_amount: str
    annual_savings_percent: Optional[int] = None
    env_plan_id_attr: Optional[str] = None


@dataclass(frozen=True)
class PlanSpec:
    code: str
    name: str
    tagline: str
    is_popular: bool
    cta: str
    max_active_projects: int
    max_members: int
    max_clients: Optional[int]
    sort_order: int
    features: List[str]
    prices: List[PriceSpec]


PLAN_CATALOG: List[PlanSpec] = [
    PlanSpec(
        code="starter",
        name="Starter",
        tagline="Free forever for solo freelancers getting started with Claude + MCP.",
        is_popular=False,
        cta="Get Started Free",
        max_active_projects=2,
        max_members=1,
        max_clients=3,
        sort_order=1,
        features=[
            "2 active projects",
            "1 workspace member",
            "3 clients",
            "Basic task management",
            "Basic milestones",
            "Client portal",
            "Claude MCP integration",
            "Basic activity history",
        ],
        prices=[
            PriceSpec("INR", "monthly", 0, "₹0"),
            PriceSpec("INR", "annual", 0, "₹0"),
            PriceSpec("USD", "monthly", 0, "$0"),
            PriceSpec("USD", "annual", 0, "$0"),
        ],
    ),
    PlanSpec(
        code="solo",
        name="Solo",
        tagline="Everything an independent professional or boutique studio needs.",
        is_popular=True,
        cta="Get Solo",
        max_active_projects=10,
        max_members=3,
        max_clients=None,
        sort_order=2,
        features=[
            "10 active projects",
            "3 workspace members",
            "Unlimited clients",
            "Unlimited tasks and milestones",
            "Client approvals",
            "Full Claude MCP integration",
            "Activity history",
            "Shareable client portals",
        ],
        prices=[
            PriceSpec("INR", "monthly", 14900, "₹149", None, "razorpay_plan_solo_inr_monthly"),
            PriceSpec("INR", "annual", 149900, "₹1,499", 16, "razorpay_plan_solo_inr_annual"),
            PriceSpec("USD", "monthly", 599, "$5.99", None, "razorpay_plan_solo_usd_monthly"),
            PriceSpec("USD", "annual", 5999, "$59.99", 16, "razorpay_plan_solo_usd_annual"),
        ],
    ),
    PlanSpec(
        code="studio",
        name="Studio",
        tagline="Built for growing creative studios, agencies, and dev teams.",
        is_popular=False,
        cta="Get Studio",
        max_active_projects=50,
        max_members=5,
        max_clients=None,
        sort_order=3,
        features=[
            "50 active projects",
            "5 workspace members",
            "Everything in Solo",
            "Advanced reporting",
            "Project templates",
            "Expanded activity history",
            "Team collaboration",
        ],
        prices=[
            PriceSpec("INR", "monthly", 39900, "₹399", None, "razorpay_plan_studio_inr_monthly"),
            PriceSpec("INR", "annual", 399900, "₹3,999", 16, "razorpay_plan_studio_inr_annual"),
            PriceSpec("USD", "monthly", 1499, "$14.99", None, "razorpay_plan_studio_usd_monthly"),
            PriceSpec("USD", "annual", 14999, "$149.99", 16, "razorpay_plan_studio_usd_annual"),
        ],
    ),
]

PLAN_MAP: Dict[str, PlanSpec] = {p.code: p for p in PLAN_CATALOG}


def get_plan_spec(plan_code: str) -> PlanSpec:
    return PLAN_MAP.get(plan_code, PLAN_MAP["starter"])


def get_price_spec(plan_code: str, currency: str, interval: str) -> PriceSpec:
    plan = get_plan_spec(plan_code)
    currency_upper = currency.upper()
    interval_lower = interval.lower()
    for p in plan.prices:
        if p.currency == currency_upper and p.interval == interval_lower:
            return p
    raise ValueError(f"Unsupported price combination: {plan_code}/{currency}/{interval}")


def get_provider_plan_id(plan_code: str, currency: str, interval: str) -> Optional[str]:
    spec = get_price_spec(plan_code, currency, interval)
    if not spec.env_plan_id_attr:
        return None
    settings = get_settings()
    val = getattr(settings, spec.env_plan_id_attr, "")
    return val.strip() or None


def sync_plan_catalog(db: Session) -> None:
    """Idempotently sync the authoritative plan catalog into the database."""
    settings = get_settings()
    for spec in PLAN_CATALOG:
        plan = db.query(Plan).filter(Plan.code == spec.code).first()
        if not plan:
            plan = Plan(
                code=spec.code,
                name=spec.name,
                tagline=spec.tagline,
                is_popular=spec.is_popular,
                max_active_projects=spec.max_active_projects,
                max_members=spec.max_members,
                max_clients=spec.max_clients,
                features_json=json.dumps(spec.features),
                sort_order=spec.sort_order,
            )
            db.add(plan)
            db.flush()
        else:
            plan.name = spec.name
            plan.tagline = spec.tagline
            plan.is_popular = spec.is_popular
            plan.max_active_projects = spec.max_active_projects
            plan.max_members = spec.max_members
            plan.max_clients = spec.max_clients
            plan.features_json = json.dumps(spec.features)
            plan.sort_order = spec.sort_order

        for pspec in spec.prices:
            provider_pid = getattr(settings, pspec.env_plan_id_attr, "") if pspec.env_plan_id_attr else None
            provider_pid = (provider_pid or "").strip() or None
            existing = (
                db.query(PlanPrice)
                .filter(
                    PlanPrice.plan_id == plan.id,
                    PlanPrice.currency == pspec.currency,
                    PlanPrice.interval == pspec.interval,
                )
                .first()
            )
            if not existing:
                db.add(
                    PlanPrice(
                        plan_id=plan.id,
                        currency=pspec.currency,
                        interval=pspec.interval,
                        amount_minor=pspec.amount_minor,
                        display_amount=pspec.display_amount,
                        provider_plan_id=provider_pid,
                    )
                )
            else:
                existing.amount_minor = pspec.amount_minor
                existing.display_amount = pspec.display_amount
                if provider_pid:
                    existing.provider_plan_id = provider_pid
    db.commit()
