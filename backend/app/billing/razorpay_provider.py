import hashlib
import hmac
from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional

from fastapi import HTTPException, status

from app.config import get_settings


class BillingProvider(ABC):
    name: str

    @abstractmethod
    def is_configured(self) -> bool:
        ...

    @abstractmethod
    def allowed_payment_methods(self, currency: str) -> List[str]:
        ...

    @abstractmethod
    def ensure_plan(
        self,
        *,
        plan_code: str,
        plan_name: str,
        currency: str,
        interval: str,
        amount_minor: int,
        existing_provider_plan_id: Optional[str],
    ) -> str:
        ...

    @abstractmethod
    def create_subscription(
        self,
        *,
        plan_code: str,
        plan_name: str,
        currency: str,
        interval: str,
        amount_minor: int,
        provider_plan_id: str,
        notes: Dict[str, str],
    ) -> Dict[str, Any]:
        ...

    @abstractmethod
    def verify_subscription_signature(
        self,
        *,
        payment_id: str,
        subscription_id: str,
        signature: str,
    ) -> bool:
        ...

    @abstractmethod
    def verify_webhook_signature(self, *, raw_body: bytes, signature: str) -> bool:
        ...

    @abstractmethod
    def cancel_subscription(self, provider_subscription_id: str, *, cancel_at_cycle_end: bool = True) -> Dict[str, Any]:
        ...

    @abstractmethod
    def pause_subscription(self, provider_subscription_id: str) -> Dict[str, Any]:
        ...

    @abstractmethod
    def resume_subscription(self, provider_subscription_id: str) -> Dict[str, Any]:
        ...


class RazorpayBillingProvider(BillingProvider):
    name = "razorpay"

    def __init__(self) -> None:
        self.settings = get_settings()

    def is_configured(self) -> bool:
        return bool(self.settings.razorpay_key_id.strip() and self.settings.razorpay_key_secret.strip())

    def _client(self):
        if not self.is_configured():
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=(
                    "Razorpay credentials are not configured on this server. "
                    "Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in your environment to enable checkout."
                ),
            )
        import razorpay

        return razorpay.Client(auth=(self.settings.razorpay_key_id, self.settings.razorpay_key_secret))

    def allowed_payment_methods(self, currency: str) -> List[str]:
        # Domestic INR supports cards, UPI, emandate, netbanking; international USD supports cards only.
        if currency.upper() == "INR":
            return ["card", "upi", "emandate", "netbanking"]
        return ["card"]

    def ensure_plan(
        self,
        *,
        plan_code: str,
        plan_name: str,
        currency: str,
        interval: str,
        amount_minor: int,
        existing_provider_plan_id: Optional[str],
    ) -> str:
        if existing_provider_plan_id:
            return existing_provider_plan_id

        if currency.upper() == "USD" and not self.settings.razorpay_enable_usd:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="International USD recurring subscriptions are not enabled on this merchant account yet.",
            )

        client = self._client()
        period = "yearly" if interval == "annual" else "monthly"
        payload = {
            "period": period,
            "interval": 1,
            "item": {
                "name": f"ClientFlow {plan_name} ({currency.upper()} {interval.title()})",
                "amount": amount_minor,
                "currency": currency.upper(),
                "description": f"ClientFlow {plan_name} subscription ({interval})",
            },
            "notes": {
                "plan_code": plan_code,
                "currency": currency.upper(),
                "interval": interval,
                "mode": self.settings.effective_razorpay_mode,
            },
        }
        try:
            plan_resp = client.plan.create(data=payload)
            return plan_resp["id"]
        except Exception as exc:
            if currency.upper() == "USD":
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Unable to provision USD Razorpay plan (check international payment approval): {exc}",
                )
            raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=f"Razorpay plan error: {exc}")

    def create_subscription(
        self,
        *,
        plan_code: str,
        plan_name: str,
        currency: str,
        interval: str,
        amount_minor: int,
        provider_plan_id: str,
        notes: Dict[str, str],
    ) -> Dict[str, Any]:
        if currency.upper() == "USD" and not self.settings.razorpay_enable_usd:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="International USD recurring checkout is disabled until approved on the merchant account.",
            )
        client = self._client()
        total_count = 10 if interval == "annual" else 120
        sub_payload = {
            "plan_id": provider_plan_id,
            "total_count": total_count,
            "quantity": 1,
            "customer_notify": 1,
            "notes": notes,
        }
        try:
            return client.subscription.create(data=sub_payload)
        except Exception as exc:
            raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=f"Razorpay checkout error: {exc}")

    def verify_subscription_signature(
        self,
        *,
        payment_id: str,
        subscription_id: str,
        signature: str,
    ) -> bool:
        secret = self.settings.razorpay_key_secret.strip()
        if not secret or not payment_id or not subscription_id or not signature:
            return False
        message = f"{payment_id}|{subscription_id}".encode("utf-8")
        expected = hmac.new(secret.encode("utf-8"), message, hashlib.sha256).hexdigest()
        return hmac.compare_digest(expected, signature.strip())

    def verify_webhook_signature(self, *, raw_body: bytes, signature: str) -> bool:
        secret = self.settings.razorpay_webhook_secret.strip()
        if not secret or not signature:
            return False
        expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
        return hmac.compare_digest(expected, signature.strip())

    def cancel_subscription(self, provider_subscription_id: str, *, cancel_at_cycle_end: bool = True) -> Dict[str, Any]:
        client = self._client()
        return client.subscription.cancel(
            provider_subscription_id,
            {"cancel_at_cycle_end": 1 if cancel_at_cycle_end else 0},
        )

    def pause_subscription(self, provider_subscription_id: str) -> Dict[str, Any]:
        client = self._client()
        return client.subscription.pause(provider_subscription_id, {"pause_at": "now"})

    def resume_subscription(self, provider_subscription_id: str) -> Dict[str, Any]:
        client = self._client()
        return client.subscription.resume(provider_subscription_id, {"resume_at": "now"})


def get_billing_provider() -> BillingProvider:
    return RazorpayBillingProvider()
