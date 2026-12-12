from app.database import SessionLocal
from app.models import WorkspaceMembership
from tests.conftest import register_and_onboard


def test_security_headers_and_no_secret_leakage(client):
    user = register_and_onboard(client, "sec_owner@audit.dev", "Audit Studio")
    h = user["headers"]

    me = client.get("/api/auth/me", headers=h)
    assert me.status_code == 200
    assert me.headers.get("X-Content-Type-Options") == "nosniff"
    assert me.headers.get("X-Frame-Options") == "DENY"
    assert me.headers.get("Cache-Control") == "no-store"
    assert "hashed_password" not in me.text

    sub = client.get("/api/billing/subscription", headers=h)
    assert sub.status_code == 200
    assert "razorpay_key_secret" not in sub.text
    assert "webhook_secret" not in sub.text


def test_mcp_rejects_query_param_token(client):
    user = register_and_onboard(client, "sec_mcp@audit.dev", "MCP Audit Studio")
    tok = client.post("/api/auth/mcp-tokens", json={"name": "Audit"}, headers=user["headers"]).json()["token"]

    # Query-string token must be rejected so tokens never appear in server access logs
    resp = client.post(
        f"/mcp?token={tok}",
        json={"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {}},
        headers={"Accept": "application/json, text/event-stream"},
    )
    assert resp.status_code == 401


def test_non_admin_member_blocked_from_billing_history_and_invoices(client):
    owner = register_and_onboard(client, "sec_adm@audit.dev", "RBAC Studio")
    member = register_and_onboard(client, "sec_mem@audit.dev", "Other Studio")
    member_id = member["user"]["id"]
    owner_wid = owner["workspace"]["id"]

    # Attach member user as non-admin 'member' on owner's workspace
    db = SessionLocal()
    try:
        db.query(WorkspaceMembership).filter(WorkspaceMembership.user_id == member_id).delete()
        db.add(WorkspaceMembership(workspace_id=owner_wid, user_id=member_id, role="member"))
        db.commit()
    finally:
        db.close()

    login_mem = client.post("/api/auth/login", json={"email": "sec_mem@audit.dev", "password": "Password123!"})
    mem_headers = {"Authorization": f"Bearer {login_mem.json()['access_token']}"}

    assert client.get("/api/billing/history", headers=mem_headers).status_code == 403
    assert client.get("/api/billing/invoices", headers=mem_headers).status_code == 403
