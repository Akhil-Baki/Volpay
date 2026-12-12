import json
from tests.conftest import register_and_onboard


def _mcp_rpc(client, token: str, method: str, params: dict | None = None, req_id: int | None = 1, path: str = "/mcp"):
    payload: dict = {"jsonrpc": "2.0", "method": method}
    if req_id is not None:
        payload["id"] = req_id
    if params is not None:
        payload["params"] = params
    return client.post(
        path,
        json=payload,
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/json, text/event-stream",
            "Content-Type": "application/json",
        },
    )


def _extract_tool_result(resp) -> dict:
    assert resp.status_code == 200, resp.text
    data = resp.json()
    result = data["result"]
    if "structuredContent" in result and result["structuredContent"]:
        sc = result["structuredContent"]
        return sc["result"] if isinstance(sc, dict) and "result" in sc and len(sc) == 1 else sc
    text = result["content"][0]["text"]
    return json.loads(text)


def test_mcp_auth_discovery_and_end_to_end_tools(client):
    # Unauthenticated MCP call (no trailing slash) must return 401, not 405
    unauth = client.post(
        "/mcp",
        json={"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {}},
        headers={"Accept": "application/json, text/event-stream"},
    )
    assert unauth.status_code == 401

    user = register_and_onboard(client, "claude_user@mcp.dev", "MCP Test Studio")
    h = user["headers"]

    # Generate scoped per-user MCP token
    tok_resp = client.post("/api/auth/mcp-tokens", json={"name": "Claude Test"}, headers=h)
    assert tok_resp.status_code == 201
    mcp_token = tok_resp.json()["token"]
    token_id = tok_resp.json()["id"]

    # 0. MCP initialize handshake on /mcp (exact Claude connector URL)
    init_resp = _mcp_rpc(
        client,
        mcp_token,
        "initialize",
        {
            "protocolVersion": "2025-03-26",
            "capabilities": {},
            "clientInfo": {"name": "claude-test", "version": "1.0.0"},
        },
        req_id=0,
        path="/mcp",
    )
    assert init_resp.status_code == 200, init_resp.text
    assert init_resp.json()["result"]["serverInfo"]["name"] == "ClientFlow"

    # 1. Discover all 12 tools via MCP tools/list
    list_resp = _mcp_rpc(client, mcp_token, "tools/list")
    assert list_resp.status_code == 200, list_resp.text
    tool_names = {t["name"] for t in list_resp.json()["result"]["tools"]}
    expected_tools = {
        "create_project",
        "get_projects",
        "get_project_details",
        "update_project",
        "add_task",
        "update_task",
        "add_milestone",
        "update_milestone",
        "create_approval",
        "get_pending_approvals",
        "publish_project",
        "get_dashboard_summary",
    }
    assert expected_tools.issubset(tool_names)

    # 2. Call create_project through MCP (simulating Claude)
    create_resp = _mcp_rpc(
        client,
        mcp_token,
        "tools/call",
        {
            "name": "create_project",
            "arguments": {
                "name": "Claude Created Website",
                "client_name": "Nova Client",
                "description": "Created live via Claude MCP",
                "deadline": "2027-02-01",
                "priority": "high",
            },
        },
        req_id=2,
    )
    proj = _extract_tool_result(create_resp)
    assert "id" in proj, f"Unexpected MCP tool response: {create_resp.text}"
    pid = proj["id"]
    assert proj["name"] == "Claude Created Website"
    assert proj["client_name"] == "Nova Client"

    # 3. Verify project immediately appears in REST API (dashboard)
    rest_projects = client.get("/api/projects", headers=h).json()
    assert any(p["id"] == pid for p in rest_projects)

    # 4. Add task via MCP, edit it via REST, verify update via MCP
    task_res = _extract_tool_result(
        _mcp_rpc(
            client,
            mcp_token,
            "tools/call",
            {"name": "add_task", "arguments": {"project_id": pid, "title": "Build hero section", "priority": "high"}},
            req_id=3,
        )
    )
    tid = task_res["id"]

    # Human edits task in ClientFlow UI/REST
    assert client.patch(f"/api/tasks/{tid}", json={"status": "completed"}, headers=h).status_code == 200

    # Verify via MCP get_project_details
    details = _extract_tool_result(
        _mcp_rpc(client, mcp_token, "tools/call", {"name": "get_project_details", "arguments": {"project_id": pid}}, req_id=4)
    )
    assert details["tasks"][0]["status"] == "completed"

    # 5. Create approval & publish portal via MCP
    app_res = _extract_tool_result(
        _mcp_rpc(
            client,
            mcp_token,
            "tools/call",
            {"name": "create_approval", "arguments": {"project_id": pid, "title": "Hero Section v1"}},
            req_id=5,
        )
    )
    assert app_res["status"] == "pending_review"

    portal_res = _extract_tool_result(
        _mcp_rpc(client, mcp_token, "tools/call", {"name": "publish_project", "arguments": {"project_id": pid}}, req_id=6)
    )
    assert "/portal/" in portal_res["portal_url"]

    # 6. Verify dashboard summary via MCP
    summary = _extract_tool_result(
        _mcp_rpc(client, mcp_token, "tools/call", {"name": "get_dashboard_summary", "arguments": {}}, req_id=7)
    )
    assert summary["total_projects"] == 1
    assert summary["pending_approvals_count"] == 1

    # 7. Verify activity attribution to Claude
    claude_acts = client.get("/api/activity?actor_type=claude", headers=h).json()
    assert len(claude_acts) >= 4
    assert all(a["actor_type"] == "claude" for a in claude_acts)

    # 8. Verify Starter limit enforced through MCP too (2 active projects max)
    p2 = _extract_tool_result(
        _mcp_rpc(client, mcp_token, "tools/call", {"name": "create_project", "arguments": {"name": "Second Project"}}, req_id=8)
    )
    assert p2["id"]
    p3 = _extract_tool_result(
        _mcp_rpc(client, mcp_token, "tools/call", {"name": "create_project", "arguments": {"name": "Third Project"}}, req_id=9)
    )
    assert p3["status_code"] == 402

    # 9. Revoke MCP token -> subsequent MCP calls return 401
    assert client.delete(f"/api/auth/mcp-tokens/{token_id}", headers=h).status_code == 204
    revoked_resp = _mcp_rpc(client, mcp_token, "tools/list", req_id=10)
    assert revoked_resp.status_code == 401
