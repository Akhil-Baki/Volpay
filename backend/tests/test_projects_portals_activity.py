from tests.conftest import register_and_onboard


def test_full_project_task_milestone_approval_and_portal_flow(client):
    user = register_and_onboard(client, "studio@flow.dev", "Flow Studio")
    h = user["headers"]

    # Create client with private notes
    c_resp = client.post(
        "/api/clients",
        json={"name": "Acme Corp", "email": "ceo@acme.dev", "notes": "PRIVATE INTERNAL MARGIN NOTE"},
        headers=h,
    )
    assert c_resp.status_code == 201
    client_id = c_resp.json()["id"]

    # Create project
    p_resp = client.post(
        "/api/projects",
        json={
            "name": "Acme Redesign",
            "client_id": client_id,
            "description": "Redesign marketing website",
            "priority": "high",
            "deadline": "2027-01-15",
        },
        headers=h,
    )
    assert p_resp.status_code == 201
    pid = p_resp.json()["id"]

    # Add 2 tasks and complete 1 -> 50% task progress
    t1 = client.post(f"/api/projects/{pid}/tasks", json={"title": "Wireframes", "priority": "high"}, headers=h)
    t2 = client.post(f"/api/projects/{pid}/tasks", json={"title": "Visual UI", "priority": "medium"}, headers=h)
    assert t1.status_code == 201 and t2.status_code == 201

    upd = client.patch(f"/api/tasks/{t1.json()['id']}", json={"status": "completed"}, headers=h)
    assert upd.status_code == 200
    assert upd.json()["status"] == "completed"

    # Add milestone and complete it -> weighted progress = 50*0.7 + 100*0.3 = 65%
    m1 = client.post(
        f"/api/projects/{pid}/milestones",
        json={"title": "Phase 1 Signoff", "due_date": "2027-01-05"},
        headers=h,
    )
    assert m1.status_code == 201
    client.patch(f"/api/milestones/{m1.json()['id']}", json={"status": "completed"}, headers=h)

    detail = client.get(f"/api/projects/{pid}", headers=h).json()
    assert detail["progress"] == 65

    # Submit deliverable for approval
    a1 = client.post(
        f"/api/projects/{pid}/approvals",
        json={"title": "Homepage Mockup v1", "description": "Desktop & mobile layouts"},
        headers=h,
    )
    assert a1.status_code == 201
    aid = a1.json()["id"]

    # Publish public client portal
    portal_resp = client.post(f"/api/projects/{pid}/portal/publish", headers=h)
    assert portal_resp.status_code == 200
    token = portal_resp.json()["token"]

    # Access portal WITHOUT authentication headers (incognito client simulation)
    pub = client.get(f"/api/portal/{token}")
    assert pub.status_code == 200
    pub_data = pub.json()
    assert pub_data["project_name"] == "Acme Redesign"
    assert pub_data["progress"] == 65
    assert "PRIVATE INTERNAL MARGIN NOTE" not in pub.text  # Private notes must never leak!
    assert len(pub_data["approvals"]) == 1

    # Client approves deliverable via public portal
    rev = client.post(
        f"/api/portal/{token}/approvals/{aid}/review",
        json={"decision": "approved", "feedback": "Looks clean and ready to ship!"},
    )
    assert rev.status_code == 200
    assert rev.json()["status"] == "approved"

    # Verify activity history includes client approval
    acts = client.get("/api/activity?actor_type=client", headers=h).json()
    assert any("approved deliverable" in a["description"] for a in acts)

    # Revoke portal -> public access must now return 404
    assert client.delete(f"/api/projects/{pid}/portal", headers=h).status_code == 204
    assert client.get(f"/api/portal/{token}").status_code == 404
