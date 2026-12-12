import os
import tempfile

# Configure isolated test database & test Razorpay secrets BEFORE importing app
_tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp_db.close()

os.environ["ENVIRONMENT"] = "test"
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp_db.name}"
os.environ["SECRET_KEY"] = "test-secret-key-clientflow-at-least-32-bytes-long"
os.environ["RAZORPAY_KEY_ID"] = "rzp_test_clientflow123"
os.environ["RAZORPAY_KEY_SECRET"] = "test_rzp_secret_key_for_hmac_verification"
os.environ["RAZORPAY_WEBHOOK_SECRET"] = "test_rzp_webhook_secret_for_hmac"
os.environ["RAZORPAY_ENVIRONMENT"] = "test"

import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.database import Base, engine
from app.main import app
from app.security.rate_limit import auth_rate_limiter, mcp_rate_limiter, portal_rate_limiter

get_settings.cache_clear()


@pytest.fixture(scope="session")
def client():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as c:
        yield c
    Base.metadata.drop_all(bind=engine)
    engine.dispose()
    try:
        os.unlink(_tmp_db.name)
    except OSError:
        pass


@pytest.fixture(autouse=True)
def reset_rate_limiters():
    auth_rate_limiter.reset()
    portal_rate_limiter.reset()
    mcp_rate_limiter.reset()


def register_and_onboard(client: TestClient, email: str, workspace_name: str, country: str = "IN") -> dict:
    r = client.post(
        "/api/auth/register",
        json={"full_name": "Test User", "email": email, "password": "Password123!"},
    )
    assert r.status_code == 201, r.text
    token = r.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    r2 = client.post(
        "/api/auth/onboarding/workspace",
        json={
            "workspace_name": workspace_name,
            "business_type": "Design agency",
            "billing_country": country,
        },
        headers=headers,
    )
    assert r2.status_code == 200, r2.text
    token = r2.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    r3 = client.post(
        "/api/auth/onboarding/profile",
        json={"full_name": "Test User", "job_title": "Founder", "complete_onboarding": True},
        headers=headers,
    )
    assert r3.status_code == 200, r3.text
    return {"headers": headers, "workspace": r2.json()["workspace"], "user": r3.json()["user"]}
