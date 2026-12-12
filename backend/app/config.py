from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    environment: str = "development"
    secret_key: str = "dev-insecure-change-me-in-production-clientflow-key-32bytes"
    public_app_url: str = "http://localhost:8000"
    frontend_url: str = "http://localhost:5173"
    allowed_hosts: str = "localhost,127.0.0.1,testserver"

    database_url: str = "sqlite:///./clientflow.db"

    # Auth / Session
    access_token_expire_minutes: int = 60 * 24 * 7  # 7 days
    cookie_name: str = "cf_session"
    csrf_cookie_name: str = "cf_csrf"

    # Razorpay (supports both RAZORPAY_MODE and RAZORPAY_ENVIRONMENT)
    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    razorpay_webhook_secret: str = ""
    razorpay_mode: str = ""
    razorpay_environment: str = "test"
    razorpay_enable_usd: bool = True

    razorpay_plan_solo_inr_monthly: str = ""
    razorpay_plan_solo_inr_annual: str = ""
    razorpay_plan_solo_usd_monthly: str = ""
    razorpay_plan_solo_usd_annual: str = ""
    razorpay_plan_studio_inr_monthly: str = ""
    razorpay_plan_studio_inr_annual: str = ""
    razorpay_plan_studio_usd_monthly: str = ""
    razorpay_plan_studio_usd_annual: str = ""

    billing_grace_period_days: int = 5
    billing_default_tax_rate: float = 0.0

    @property
    def effective_razorpay_mode(self) -> str:
        mode = (self.razorpay_mode or self.razorpay_environment or "test").strip().lower()
        return "live" if mode == "live" else "test"

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"

    @property
    def allowed_hosts_list(self) -> List[str]:
        hosts = [h.strip() for h in self.allowed_hosts.split(",") if h.strip()]
        if self.public_app_url:
            from urllib.parse import urlparse

            parsed = urlparse(self.public_app_url)
            if parsed.hostname and parsed.hostname not in hosts:
                hosts.append(parsed.hostname)
        return hosts

    @property
    def cors_origins(self) -> List[str]:
        origins = []
        for url in [self.frontend_url, self.public_app_url, "http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:8000"]:
            if url and url.rstrip("/") not in origins:
                origins.append(url.rstrip("/"))
        return origins

    @property
    def normalized_database_url(self) -> str:
        url = self.database_url
        if url.startswith("postgres://"):
            url = url.replace("postgres://", "postgresql+psycopg2://", 1)
        elif url.startswith("postgresql://") and "+psycopg" not in url:
            url = url.replace("postgresql://", "postgresql+psycopg2://", 1)
        return url


@lru_cache()
def get_settings() -> Settings:
    return Settings()
