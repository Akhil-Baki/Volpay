import hashlib
import hmac
import json

from app.billing.razorpay_provider import RazorpayBillingProvider
from app.config import get_settings
from app.database import SessionLocal
from app.models import Subscription
from tests.conftest import register_and_onboard


def test_pricing_catalog_matches_approved_launch_prices(client):
    resp = client.get("/api/billing/plans")
    assert resp.status_code == 200
    plans = {p["code"]: p for p in resp.json()}
    assert set(plans.keys()) == {"starter", "solo", "studio"}

    def price_of(code, currency, interval):
        return next(
            p["amount_minor"]
            for p in plans[code]["prices"]
            if p["currency"] == currency and p["interval"] == interval
        )

    assert price_of("starter", "INR", "monthly") == 0
    assert price_of("starter", "USD", "monthly") == 0
    assert price_of("solo", "INR", "monthly") == 14900
    assert price_of("solo", "INR", "annual") == 149900
    assert price_of("solo", "USD", "monthly") == 599
    assert price_of("solo", "USD", "annual") == 5999
    assert price_of("studio", "INR", "monthly") == 39900
    assert price_of("studio", "INR", "annual") == 399900
    assert price_of("studio", "USD", "monthly") == 1499
    assert price_of("studio", "USD", "annual") == 14999

    # Verify USD excludes UPI
    provider = RazorpayBillingProvider()
    assert "upi" in provider.allowed_payment_methods("INR")
    assert "upi" not in provider.allowed_payment_methods("USD")


def test_starter_limits_and_razorpay_signature_and_webhooks(client):
    user = register_and_onboard(client, "billing@test.dev", "Billing Studio")
    h = user["headers"]
    wid = user["workspace"]["id"]

    # Starter allows 2 active projects; 3rd must fail with 402
    assert client.post("/api/projects", json={"name": "P1"}, headers=h).status_code == 201
    assert client.post("/api/projects", json={"name": "P2"}, headers=h).status_code == 201
    p3 = client.post("/api/projects", json={"name": "P3"}, headers=h)
    assert p3.status_code == 402

    # Starter allows 3 clients; 4th must fail with 402
    for i in range(3):
        assert client.post("/api/clients", json={"name": f"Client {i}"}, headers=h).status_code == 201
    assert client.post("/api/clients", json={"name": "Client 4"}, headers=h).status_code == 402

    # Prepare a pending Razorpay subscription record as created by checkout
    db = SessionLocal()
    try:
        sub = db.query(Subscription).filter(Subscription.workspace_id == wid).first()
        sub.plan_code = "solo"
        sub.status = "pending"
        sub.currency = "INR"
        sub.interval = "monthly"
        sub.amount_minor = 14900
        sub.provider = "razorpay"
        sub.provider_subscription_id = "sub_test_12345"
        db.commit()
    finally:
        db.close()

    # Invalid signature must be rejected and NOT unlock Solo
    bad_verify = client.post(
        "/api/billing/verify-subscription",
        json={
            "razorpay_payment_id": "pay_test_001",
            "razorpay_subscription_id": "sub_test_12345",
            "razorpay_signature": "invalid_sig",
        },
        headers=h,
    )
    assert bad_verify.status_code == 400
    assert client.post("/api/projects", json={"name": "P3 Still Blocked"}, headers=h).status_code == 402

    # Valid HMAC-SHA256 checkout signature activates Solo and creates invoice
    settings = get_settings()
    valid_sig = hmac.new(
        settings.razorpay_key_secret.encode("utf-8"),
        b"pay_test_001|sub_test_12345",
        hashlib.sha256,
    ).hexdigest()

    good_verify = client.post(
        "/api/billing/verify-subscription",
        json={
            "razorpay_payment_id": "pay_test_001",
            "razorpay_subscription_id": "sub_test_12345",
            "razorpay_signature": valid_sig,
        },
        headers=h,
    )
    assert good_verify.status_code == 200
    assert good_verify.json()["status"] == "active"

    # Pause & resume lifecycle via webhooks (plus refund webhook test)
    settings = get_settings()

    def send_wh(event_type: str, event_id: str, extra_payload: dict | None = None):
        body = json.dumps({"event": event_type, "payload": extra_payload or {"subscription": {"entity": {"id": "sub_test_12345"}}}}).encode("utf-8")
        sig = hmac.new(settings.razorpay_webhook_secret.encode("utf-8"), body, hashlib.sha256).hexdigest()
        return client.post(
            "/api/billing/webhook/razorpay",
            content=body,
            headers={"X-Razorpay-Signature": sig, "X-Razorpay-Event-Id": event_id},
        )

    assert send_wh("subscription.paused", "evt_pause_1").json()["subscription_status"] == "paused"
    assert send_wh("subscription.resumed", "evt_resume_1").json()["subscription_status"] == "active"

    # Now 3rd project succeeds under Solo!
    assert client.post("/api/projects", json={"name": "P3 Unlocked"}, headers=h).status_code == 201

    # Invoice & payment history exist
    assert len(client.get("/api/billing/invoices", headers=h).json()) == 1
    assert len(client.get("/api/billing/history", headers=h).json()) == 1

    # Webhook signature validation + idempotency + expiry without data loss
    webhook_payload = json.dumps(
        {
            "event": "subscription.charged",
            "payload": {
                "subscription": {"entity": {"id": "sub_test_12345", "status": "active"}},
                "payment": {
                    "entity": {
                        "id": "pay_test_renewal_002",
                        "amount": 599,
                        "currency": "USD",
                        "base_amount": 50000,
                        "method": "card",
                        "status": "captured",
                    }
                },
            },
        }
    ).encode("utf-8")

    # Invalid webhook signature rejected
    assert (
        client.post(
            "/api/billing/webhook/razorpay",
            content=webhook_payload,
            headers={"X-Razorpay-Signature": "wrong", "X-Razorpay-Event-Id": "evt_1"},
        ).status_code
        == 400
    )

    # Valid webhook signature processed
    wh_sig = hmac.new(
        settings.razorpay_webhook_secret.encode("utf-8"),
        webhook_payload,
        hashlib.sha256,
    ).hexdigest()

    w1 = client.post(
        "/api/billing/webhook/razorpay",
        content=webhook_payload,
        headers={"X-Razorpay-Signature": wh_sig, "X-Razorpay-Event-Id": "evt_1"},
    )
    assert w1.status_code == 200
    assert w1.json()["status"] == "processed"

    # Duplicate webhook safely ignored
    w2 = client.post(
        "/api/billing/webhook/razorpay",
        content=webhook_payload,
        headers={"X-Razorpay-Signature": wh_sig, "X-Razorpay-Event-Id": "evt_1"},
    )
    assert w2.status_code == 200
    assert w2.json()["status"] == "duplicate_ignored"

    # Verify settlement details recorded separately from original USD currency
    hist = client.get("/api/billing/history", headers=h).json()
    renewal_tx = next(t for t in hist if t["provider_payment_id"] == "pay_test_renewal_002")
    assert renewal_tx["currency"] == "USD"
    assert renewal_tx["settlement_currency"] == "INR"
    assert renewal_tx["settlement_amount_minor"] == 50000

    # Expire subscription via webhook -> data is NOT deleted, but new project creation is blocked again
    exp_payload = json.dumps(
        {
            "event": "subscription.completed",
            "payload": {"subscription": {"entity": {"id": "sub_test_12345", "status": "completed"}}},
        }
    ).encode("utf-8")
    exp_sig = hmac.new(
        settings.razorpay_webhook_secret.encode("utf-8"),
        exp_payload,
        hashlib.sha256,
    ).hexdigest()
    assert (
        client.post(
            "/api/billing/webhook/razorpay",
            content=exp_payload,
            headers={"X-Razorpay-Signature": exp_sig, "X-Razorpay-Event-Id": "evt_expire_1"},
        ).status_code
        == 200
    )
    # Existing 3 projects are retained!
    assert len(client.get("/api/projects", headers=h).json()) == 3
    # Creating a 4th active project is blocked under Starter fallback
    assert client.post("/api/projects", json={"name": "P4 Blocked"}, headers=h).status_code == 402

    # Refund webhook updates transaction & invoice status
    refund_res = send_wh("payment.refunded", "evt_refund_1", {"payment": {"entity": {"id": "pay_test_001"}}})
    assert refund_res.status_code == 200
    invs = client.get("/api/billing/invoices", headers=h).json()
    inv_001 = next(i for i in invs if i["provider_payment_id"] == "pay_test_001")
    assert inv_001["status"] == "refunded"


def test_checkout_endpoint_provisions_plan_once_and_returns_subscription_id(client, monkeypatch):
    from app.billing.razorpay_provider import BillingProvider
    from app.services import billing_service

    created_plans = []

    class FakeProvider(BillingProvider):
        name = "razorpay"

        def is_configured(self):
            return True

        def allowed_payment_methods(self, currency):
            return ["card", "upi"] if currency == "INR" else ["card"]

        def ensure_plan(self, *, plan_code, plan_name, currency, interval, amount_minor, existing_provider_plan_id):
            if existing_provider_plan_id:
                return existing_provider_plan_id
            pid = f"plan_{plan_code}_{currency}_{interval}"
            created_plans.append(pid)
            return pid

        def create_subscription(self, *, plan_code, plan_name, currency, interval, amount_minor, provider_plan_id, notes):
            return {"id": f"sub_{notes['workspace_id'][:8]}_{provider_plan_id}"}

        def verify_subscription_signature(self, *, payment_id, subscription_id, signature):
            return True

        def verify_webhook_signature(self, *, raw_body, signature):
            return True

        def cancel_subscription(self, provider_subscription_id, *, cancel_at_cycle_end=True):
            return {"id": provider_subscription_id}

        def pause_subscription(self, provider_subscription_id):
            return {"id": provider_subscription_id}

        def resume_subscription(self, provider_subscription_id):
            return {"id": provider_subscription_id}

    monkeypatch.setattr(billing_service, "get_billing_provider", lambda: FakeProvider())

    u1 = register_and_onboard(client, "ck1@checkout.dev", "Checkout Studio 1")
    u2 = register_and_onboard(client, "ck2@checkout.dev", "Checkout Studio 2")

    r1 = client.post(
        "/api/billing/checkout/subscription",
        json={"plan_code": "solo", "interval": "monthly", "currency": "INR"},
        headers=u1["headers"],
    )
    assert r1.status_code == 200, r1.text
    assert r1.json()["subscription_id"].endswith("_plan_solo_INR_monthly")
    assert r1.json()["amount_minor"] == 14900

    # Second checkout for same plan/currency/interval reuses cached provider_plan_id
    r2 = client.post(
        "/api/billing/checkout/subscription",
        json={"plan_code": "solo", "interval": "monthly", "currency": "INR"},
        headers=u2["headers"],
    )
    assert r2.status_code == 200
    assert len(created_plans) == 1

