from datetime import date, datetime
from typing import Any, Dict, List, Optional

from fastapi import HTTPException
from mcp.server.mcpserver import MCPServer
from mcp.server.transport_security import TransportSecuritySettings

from app.config import get_settings
from app.database import SessionLocal
from app.mcp.auth import McpAuthMiddleware, get_mcp_context
from app.schemas.project import (
    ApprovalCreate,
    MilestoneCreate,
    MilestoneUpdate,
    ProjectCreate,
    ProjectUpdate,
    TaskCreate,
    TaskUpdate,
)
from app.services import (
    approval_service,
    dashboard_service,
    milestone_service,
    portal_service,
    project_service,
    task_service,
)

mcp_server = MCPServer(
    name="ClientFlow",
    title="ClientFlow Project Management MCP",
    instructions=(
        "ClientFlow is a client project management SaaS. Use these tools to create and manage "
        "projects, tasks, milestones, client approval requests, and shareable client portals "
        "inside the user's authorized ClientFlow workspace."
    ),
)


def _parse_date(val: Optional[str]) -> Optional[date]:
    if not val:
        return None
    return date.fromisoformat(val.strip()[:10])


def _serialize_dates(obj: Any) -> Any:
    if isinstance(obj, (date, datetime)):
        return obj.isoformat()
    if isinstance(obj, list):
        return [_serialize_dates(i) for i in obj]
    if isinstance(obj, dict):
        return {k: _serialize_dates(v) for k, v in obj.items()}
    return obj


def _run_with_db(fn):
    ctx = get_mcp_context()
    db = SessionLocal()
    try:
        result = fn(db, ctx)
        return _serialize_dates(result)
    except HTTPException as exc:
        return {"error": exc.detail, "status_code": exc.status_code}
    except ValueError as exc:
        return {"error": str(exc), "status_code": 400}
    finally:
        db.close()


@mcp_server.tool()
def create_project(
    name: str,
    client_name: Optional[str] = None,
    description: Optional[str] = None,
    start_date: Optional[str] = None,
    deadline: Optional[str] = None,
    priority: str = "medium",
) -> Dict[str, Any]:
    """Create a new client project in the authorized ClientFlow workspace.

    Dates should be formatted as YYYY-MM-DD. Priority must be one of: low, medium, high, urgent.
    """
    def _op(db, ctx):
        payload = ProjectCreate(
            name=name,
            client_name=client_name,
            description=description,
            start_date=_parse_date(start_date),
            deadline=_parse_date(deadline),
            priority=priority,
        )
        return project_service.create_project(
            db, ctx.workspace_id, payload, actor="Claude", actor_type="claude"
        )

    return _run_with_db(_op)


@mcp_server.tool()
def get_projects(
    status: Optional[str] = None,
    client: Optional[str] = None,
) -> Dict[str, Any]:
    """List projects in the authorized ClientFlow workspace, optionally filtered by status or client name."""
    def _op(db, ctx):
        projects = project_service.list_projects(
            db, ctx.workspace_id, status_filter=status, client_name=client
        )
        return {"count": len(projects), "projects": projects}

    return _run_with_db(_op)


@mcp_server.tool()
def get_project_details(project_id: str) -> Dict[str, Any]:
    """Retrieve complete details for a project, including its tasks, milestones, approvals, and portal URL."""
    def _op(db, ctx):
        return project_service.get_project_detail(db, ctx.workspace_id, project_id)

    return _run_with_db(_op)


@mcp_server.tool()
def update_project(
    project_id: str,
    name: Optional[str] = None,
    description: Optional[str] = None,
    status: Optional[str] = None,
    priority: Optional[str] = None,
    start_date: Optional[str] = None,
    deadline: Optional[str] = None,
) -> Dict[str, Any]:
    """Update fields on an existing project. Only supplied fields are modified."""
    def _op(db, ctx):
        data_dict: Dict[str, Any] = {}
        if name is not None:
            data_dict["name"] = name
        if description is not None:
            data_dict["description"] = description
        if status is not None:
            data_dict["status"] = status
        if priority is not None:
            data_dict["priority"] = priority
        if start_date is not None:
            data_dict["start_date"] = _parse_date(start_date)
        if deadline is not None:
            data_dict["deadline"] = _parse_date(deadline)
        payload = ProjectUpdate(**data_dict)
        return project_service.update_project(
            db, ctx.workspace_id, project_id, payload, actor="Claude", actor_type="claude"
        )

    return _run_with_db(_op)


@mcp_server.tool()
def add_task(
    project_id: str,
    title: str,
    description: Optional[str] = None,
    due_date: Optional[str] = None,
    priority: str = "medium",
) -> Dict[str, Any]:
    """Add a new task to a project. Due date should be YYYY-MM-DD."""
    def _op(db, ctx):
        payload = TaskCreate(
            title=title,
            description=description,
            due_date=_parse_date(due_date),
            priority=priority,
        )
        return task_service.create_task(
            db, ctx.workspace_id, project_id, payload, actor="Claude", actor_type="claude"
        )

    return _run_with_db(_op)


@mcp_server.tool()
def update_task(
    task_id: str,
    title: Optional[str] = None,
    description: Optional[str] = None,
    status: Optional[str] = None,
    due_date: Optional[str] = None,
    priority: Optional[str] = None,
) -> Dict[str, Any]:
    """Update a task's title, description, status (todo, in_progress, completed), due_date, or priority."""
    def _op(db, ctx):
        data_dict: Dict[str, Any] = {}
        if title is not None:
            data_dict["title"] = title
        if description is not None:
            data_dict["description"] = description
        if status is not None:
            data_dict["status"] = status
        if due_date is not None:
            data_dict["due_date"] = _parse_date(due_date)
        if priority is not None:
            data_dict["priority"] = priority
        payload = TaskUpdate(**data_dict)
        return task_service.update_task(
            db, ctx.workspace_id, task_id, payload, actor="Claude", actor_type="claude"
        )

    return _run_with_db(_op)


@mcp_server.tool()
def add_milestone(
    project_id: str,
    title: str,
    description: Optional[str] = None,
    due_date: Optional[str] = None,
) -> Dict[str, Any]:
    """Add a milestone to a project. Due date should be YYYY-MM-DD."""
    def _op(db, ctx):
        payload = MilestoneCreate(
            title=title,
            description=description,
            due_date=_parse_date(due_date),
        )
        return milestone_service.create_milestone(
            db, ctx.workspace_id, project_id, payload, actor="Claude", actor_type="claude"
        )

    return _run_with_db(_op)


@mcp_server.tool()
def update_milestone(
    milestone_id: str,
    title: Optional[str] = None,
    description: Optional[str] = None,
    due_date: Optional[str] = None,
    status: Optional[str] = None,
) -> Dict[str, Any]:
    """Update a milestone's title, description, due_date, or status (pending, completed)."""
    def _op(db, ctx):
        data_dict: Dict[str, Any] = {}
        if title is not None:
            data_dict["title"] = title
        if description is not None:
            data_dict["description"] = description
        if due_date is not None:
            data_dict["due_date"] = _parse_date(due_date)
        if status is not None:
            data_dict["status"] = status
        payload = MilestoneUpdate(**data_dict)
        return milestone_service.update_milestone(
            db, ctx.workspace_id, milestone_id, payload, actor="Claude", actor_type="claude"
        )

    return _run_with_db(_op)


@mcp_server.tool()
def create_approval(
    project_id: str,
    title: str,
    description: Optional[str] = None,
) -> Dict[str, Any]:
    """Create a Pending Review client approval request for a deliverable on a project."""
    def _op(db, ctx):
        payload = ApprovalCreate(title=title, description=description, status="pending_review")
        return approval_service.create_approval(
            db, ctx.workspace_id, project_id, payload, actor="Claude", actor_type="claude"
        )

    return _run_with_db(_op)


@mcp_server.tool()
def get_pending_approvals() -> Dict[str, Any]:
    """Return all deliverables currently pending client review in the authorized workspace."""
    def _op(db, ctx):
        approvals = approval_service.list_approvals(db, ctx.workspace_id, status_filter="pending_review")
        return {"count": len(approvals), "approvals": approvals}

    return _run_with_db(_op)


@mcp_server.tool()
def publish_project(project_id: str) -> Dict[str, Any]:
    """Publish a secure, shareable public client portal for a project and return its live URL."""
    def _op(db, ctx):
        return portal_service.publish_project_portal(
            db, ctx.workspace_id, project_id, actor="Claude", actor_type="claude"
        )

    return _run_with_db(_op)


@mcp_server.tool()
def get_dashboard_summary() -> Dict[str, Any]:
    """Return workspace KPIs: total projects, active projects, pending approvals, overdue tasks, and upcoming deadlines."""
    def _op(db, ctx):
        summary = dashboard_service.get_dashboard_summary(db, ctx.workspace_id)
        return {
            "total_projects": summary["total_projects"],
            "active_projects": summary["active_projects"],
            "pending_approvals_count": summary["pending_approvals_count"],
            "overdue_tasks_count": summary["overdue_tasks_count"],
            "upcoming_deadlines": summary["upcoming_deadlines"],
            "pending_approvals": summary["pending_approvals"],
        }

    return _run_with_db(_op)


def build_mcp_asgi_app():
    import os

    settings = get_settings()
    allowed_hosts = []
    hosts = list(settings.allowed_hosts_list)
    render_host = os.environ.get("RENDER_EXTERNAL_HOSTNAME", "").strip()
    if render_host and render_host not in hosts:
        hosts.append(render_host)
    for h in hosts:
        allowed_hosts.append(h)
        allowed_hosts.append(f"{h}:*")
    transport_security = TransportSecuritySettings(
        enable_dns_rebinding_protection=settings.is_production,
        allowed_hosts=allowed_hosts,
    )
    starlette_app = mcp_server.streamable_http_app(
        streamable_http_path="/",
        stateless_http=True,
        json_response=True,
        transport_security=transport_security,
    )
    return McpAuthMiddleware(starlette_app)
