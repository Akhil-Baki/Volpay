from contextvars import ContextVar
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Optional
from urllib.parse import parse_qs

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from app.database import SessionLocal
from app.models import McpApiToken, User, Workspace
from app.security.auth import hash_token
from app.security.rate_limit import mcp_rate_limiter


@dataclass(frozen=True)
class McpAuthContext:
    user_id: str
    workspace_id: str
    user_name: str
    workspace_name: str


mcp_auth_var: ContextVar[Optional[McpAuthContext]] = ContextVar("mcp_auth_var", default=None)


def get_mcp_context() -> McpAuthContext:
    ctx = mcp_auth_var.get()
    if not ctx:
        raise PermissionError("Unauthorized MCP request. Provide a valid Bearer MCP token.")
    return ctx


def _extract_bearer_token(scope: Scope) -> Optional[str]:
    headers = dict(scope.get("headers") or [])
    auth_bytes = headers.get(b"authorization")
    if auth_bytes:
        auth_str = auth_bytes.decode("latin-1").strip()
        if auth_str.lower().startswith("bearer "):
            return auth_str.split(" ", 1)[1].strip()

    # Optional query param fallback for clients that configure URL-embedded token
    query_bytes = scope.get("query_string") or b""
    if query_bytes:
        params = parse_qs(query_bytes.decode("latin-1"))
        if "token" in params and params["token"]:
            return params["token"][0].strip()
    return None


class McpAuthMiddleware:
    """ASGI middleware enforcing per-user revocable token auth and workspace isolation for /mcp."""

    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        if scope.get("method") == "OPTIONS":
            await self.app(scope, receive, send)
            return

        raw_token = _extract_bearer_token(scope)
        if not raw_token:
            resp = JSONResponse(
                status_code=401,
                content={
                    "error": "unauthorized",
                    "message": "Missing MCP Bearer token. Generate a token in ClientFlow Settings -> Claude MCP.",
                },
                headers={"WWW-Authenticate": "Bearer"},
            )
            await resp(scope, receive, send)
            return

        db = SessionLocal()
        try:
            token_digest = hash_token(raw_token)
            token_row = (
                db.query(McpApiToken)
                .filter(McpApiToken.token_hash == token_digest, McpApiToken.revoked_at.is_(None))
                .first()
            )
            if not token_row:
                resp = JSONResponse(
                    status_code=401,
                    content={"error": "invalid_token", "message": "Invalid or revoked MCP token."},
                    headers={"WWW-Authenticate": "Bearer"},
                )
                await resp(scope, receive, send)
                return

            user = db.query(User).filter(User.id == token_row.user_id, User.is_active == True).first()  # noqa: E712
            workspace = db.query(Workspace).filter(Workspace.id == token_row.workspace_id).first()
            if not user or not workspace:
                resp = JSONResponse(
                    status_code=401,
                    content={"error": "invalid_context", "message": "Token user or workspace not found."},
                )
                await resp(scope, receive, send)
                return

            try:
                mcp_rate_limiter.check(f"mcp:{token_row.id}")
            except Exception:
                resp = JSONResponse(
                    status_code=429,
                    content={"error": "rate_limited", "message": "MCP rate limit exceeded. Try again shortly."},
                )
                await resp(scope, receive, send)
                return

            token_row.last_used_at = datetime.now(timezone.utc)
            db.commit()

            ctx = McpAuthContext(
                user_id=user.id,
                workspace_id=workspace.id,
                user_name=user.full_name,
                workspace_name=workspace.name,
            )
        finally:
            db.close()

        token_reset = mcp_auth_var.set(ctx)
        try:
            await self.app(scope, receive, send)
        finally:
            mcp_auth_var.reset(token_reset)
