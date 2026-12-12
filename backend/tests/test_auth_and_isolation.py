from tests.conftest import register_and_onboard


def test_auth_registration_login_and_password_reset(client):
    ctx = register_and_onboard(client, "alice@agency.dev", "Alice Studio")

    # Duplicate registration rejected
    dup = client.post(
        "/api/auth/register",
        json={"full_name": "Alice", "email": "alice@agency.dev", "password": "Password123!"},
    )
    assert dup.status_code == 409

    # Login works
    login_resp = client.post(
        "/api/auth/login",
        json={"email": "alice@agency.dev", "password": "Password123!"},
    )
    assert login_resp.status_code == 200
    assert login_resp.json()["workspace"]["name"] == "Alice Studio"

    # Me endpoint works
    me = client.get("/api/auth/me", headers=ctx["headers"])
    assert me.status_code == 200
    assert me.json()["user"]["onboarding_completed"] is True

    # Forgot + reset password
    forgot = client.post("/api/auth/forgot-password", json={"email": "alice@agency.dev"})
    assert forgot.status_code == 200
    dev_token = forgot.json()["dev_reset_token"]

    reset = client.post(
        "/api/auth/reset-password",
        json={"token": dev_token, "new_password": "NewPassword456!"},
    )
    assert reset.status_code == 200

    # Old password fails, new password succeeds
    bad = client.post("/api/auth/login", json={"email": "alice@agency.dev", "password": "Password123!"})
    assert bad.status_code == 401
    good = client.post("/api/auth/login", json={"email": "alice@agency.dev", "password": "NewPassword456!"})
    assert good.status_code == 200


def test_cross_workspace_isolation(client):
    user_a = register_and_onboard(client, "owner_a@iso.dev", "Workspace A")
    user_b = register_and_onboard(client, "owner_b@iso.dev", "Workspace B")

    proj_resp = client.post(
        "/api/projects",
        json={"name": "Confidential Project A", "client_name": "Secret Client"},
        headers=user_a["headers"],
    )
    assert proj_resp.status_code == 201
    project_id = proj_resp.json()["id"]

    # User B must not see or modify User A's project
    assert client.get(f"/api/projects/{project_id}", headers=user_b["headers"]).status_code == 404
    assert client.patch(f"/api/projects/{project_id}", json={"name": "Hacked"}, headers=user_b["headers"]).status_code == 404
    assert client.delete(f"/api/projects/{project_id}", headers=user_b["headers"]).status_code == 404
    assert client.get("/api/projects", headers=user_b["headers"]).json() == []
