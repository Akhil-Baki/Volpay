import contextlib
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.billing.catalog import sync_plan_catalog
from app.config import get_settings
from app.database import Base, SessionLocal, engine
from app.mcp.server import build_mcp_asgi_app, mcp_server
from app.routers import (
    approvals,
    auth,
    billing,
    clients,
    dashboard,
    milestones,
    portal,
    projects,
    tasks,
)

settings = get_settings()
mcp_asgi_app = build_mcp_asgi_app()


@contextlib.asynccontextmanager
async def lifespan(app: FastAPI):
    # Ensure schema exists for local SQLite development & tests; production runs Alembic migrations
    if not settings.is_production:
        Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        sync_plan_catalog(db)
    finally:
        db.close()

    async with contextlib.AsyncExitStack() as stack:
        await stack.enter_async_context(mcp_server.session_manager.run())
        yield


app = FastAPI(
    title="ClientFlow API",
    description="Client project management SaaS powered by remote Claude MCP (zero internal AI inference).",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Mcp-Session-Id"],
)


@app.middleware("http")
async def normalize_mcp_and_security_headers(request, call_next):
    # Ensure both /mcp and /mcp/ route directly to the mounted MCP ASGI app without 405 or 307 redirects
    if request.scope.get("path") == "/mcp":
        request.scope["path"] = "/mcp/"
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    if request.url.path.startswith("/api/"):
        response.headers.setdefault("Cache-Control", "no-store")
    return response


@app.get("/health", tags=["Health"])
def health_check():
    return {
        "status": "ok",
        "service": "clientflow",
        "environment": settings.environment,
        "mcp_endpoint": "/mcp",
    }


# REST API Routers
app.include_router(auth.router)
app.include_router(projects.router)
app.include_router(tasks.router)
app.include_router(milestones.router)
app.include_router(clients.router)
app.include_router(approvals.router)
app.include_router(portal.router)
app.include_router(dashboard.router)
app.include_router(billing.router)

# Remote Streamable HTTP MCP Server mounted at /mcp
app.mount("/mcp", mcp_asgi_app)

# Serve built production React frontend if present (single-domain deployment on Render)
FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if (FRONTEND_DIST / "index.html").exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST / "index.html"))
