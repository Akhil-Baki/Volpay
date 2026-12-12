# ClientFlow

**Your clients. Your projects. Under control.**

ClientFlow is a production-ready client project management SaaS built to be operated both through a modern web workspace and directly through **Claude via the Model Context Protocol (MCP)**.

> **Zero Internal AI Inference**: ClientFlow contains **no** OpenAI, Anthropic, Gemini, or other LLM API integrations and requires **no** AI API keys. Customers bring their own Claude subscription and connect it to ClientFlow via remote Streamable HTTP MCP. Claude does the thinking; ClientFlow persists the data, enforces workspace security and subscription entitlements, and serves live client portals.

---

## Architecture

```mermaid
flowchart LR
    C[Claude Desktop / Web] -->|Streamable HTTP + Bearer Token| MCP[/mcp FastMCP Server/]
    U[Freelancer / Agency UI] -->|REST API + HttpOnly Cookie / CSRF| API[FastAPI REST Routers]
    CL[Client Browser - No Login] -->|Public Token URL| PORTAL[/api/portal/:token]
    MCP --> SVC[Shared Business Service Layer + Entitlements]
    API --> SVC
    PORTAL --> SVC
    SVC --> DB[(SQLite Dev / PostgreSQL Prod)]
    API -->|Subscriptions API + HMAC Webhooks| RZP[Razorpay Billing]
```

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, Framer Motion, Lucide React, React Router, TanStack Query, Vitest
- **Backend**: Python 3.11+, FastAPI, SQLAlchemy 2.x, Alembic, Pydantic v2, Uvicorn, bcrypt, PyJWT
- **Database**: SQLite (local development), PostgreSQL (production on Render)
- **MCP**: Official Python `mcp` SDK (`MCPServer` / Streamable HTTP transport) mounted at `/mcp`
- **Payments**: Razorpay Subscriptions API (provider-abstracted), server-side HMAC-SHA256 checkout & webhook verification

---

## Local Setup

### 1. Environment Variables
Copy `.env.example` to `.env` in `backend/` (or export variables):

```bash
cp .env.example backend/.env
```

Key variables:
- `DATABASE_URL` (`sqlite:///./clientflow.db` locally; PostgreSQL connection string in production)
- `SECRET_KEY` (strong random 32+ char string)
- `PUBLIC_APP_URL` (`http://localhost:8000` locally; your Render HTTPS URL in production)
- `FRONTEND_URL` (`http://localhost:5173` locally; your Render HTTPS URL in production)
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_ENVIRONMENT=test`

### 2. Backend Setup & Database Migrations

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
.\.venv\Scripts\alembic.exe upgrade head
```

Seed development demo data (**Akhil's Creative Studio** — dev only, never auto-run in production):

```powershell
.\.venv\Scripts\python.exe -m app.seed --reset
# Demo credentials: akhil@creativestudio.dev / ClientFlow123!
```

Start the FastAPI + MCP server:

```powershell
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

- Swagger OpenAPI docs: `http://localhost:8000/docs`
- Health check: `http://localhost:8000/health`
- Remote MCP endpoint: `http://localhost:8000/mcp`

### 3. Frontend Development

```powershell
cd frontend
npm install
npm run dev
```

Frontend runs at `http://localhost:5173` (proxying `/api` and `/mcp` to `:8000`).

---

## Connect ClientFlow to Claude

ClientFlow exposes a real remote **Streamable HTTP MCP** endpoint at `/mcp` secured with scoped, revocable per-user Bearer tokens.

### Endpoint & Transport
- **MCP URL**: `https://<your-render-domain>/mcp` (or `http://localhost:8000/mcp` locally)
- **Transport**: Streamable HTTP
- **Authentication**: `Authorization: Bearer <your_cf_mcp_token>`

### Setup Steps
1. Sign in to ClientFlow and navigate to **Settings → Claude Remote MCP Integration**.
2. Click **Generate Token** (e.g., name it `Claude Desktop`) and copy the `cf_mcp_...` token immediately.
3. Add ClientFlow to your Claude MCP client configuration (for example, using `mcp-remote` or native Streamable HTTP connector):

```json
{
  "mcpServers": {
    "clientflow": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://<your-render-domain>/mcp",
        "--header",
        "Authorization: Bearer <YOUR_CF_MCP_TOKEN>"
      ]
    }
  }
}
```

### Available MCP Tools (12)
1. `create_project` — Create a project (resolves or creates client, enforces plan limits)
2. `get_projects` — List workspace projects with optional status/client filter
3. `get_project_details` — Full project details, tasks, milestones, approvals, portal URL
4. `update_project` — Update only supplied project fields
5. `add_task` — Add a task to a project
6. `update_task` — Update task status (`todo`, `in_progress`, `completed`), due date, priority
7. `add_milestone` — Add a project milestone
8. `update_milestone` — Update or complete a milestone
9. `create_approval` — Submit a deliverable as `pending_review`
10. `get_pending_approvals` — List all deliverables waiting for client review
11. `publish_project` — Generate a secure shareable client portal URL
12. `get_dashboard_summary` — Workspace KPIs, overdue tasks, upcoming deadlines

### Example Prompts to Try in Claude
- *"Create a Website Redesign project for ABC Technologies due 2027-02-15 with high priority."*
- *"Add 3 tasks to the Website Redesign project: wireframes, pricing page UI, and Figma handoff."*
- *"Submit 'Homepage Mockup v1' for client approval on Website Redesign and publish the client portal link."*
- *"Give me my ClientFlow dashboard summary and list pending approvals."*

---

## Subscription Pricing & Razorpay Billing

All pricing is returned from a single authoritative backend catalog (`GET /api/billing/plans`):

| Plan | India (INR) | International (USD) | Limits |
|---|---|---|---|
| **Starter** | ₹0 forever | $0 forever | 2 active projects, 1 seat, 3 clients, Claude MCP included |
| **Solo** *(Most Popular)* | ₹149/mo · ₹1,499/yr | $5.99/mo · $59.99/yr | 10 active projects, 3 seats, unlimited clients, full MCP |
| **Studio** | ₹399/mo · ₹3,999/yr | $14.99/mo · $149.99/yr | 50 active projects, 5 seats, unlimited clients, team collaboration |

### Razorpay Setup & Webhooks
1. Create a Razorpay account and enable **Test Mode** API keys (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`).
2. Configure a webhook in Razorpay Dashboard pointing to:
   `POST https://<your-render-domain>/api/billing/webhook/razorpay`
3. Set `RAZORPAY_WEBHOOK_SECRET` and subscribe to `subscription.*` and `payment.*` events.
4. **Regional & Tax Notice**: UPI is only offered for domestic `INR` subscriptions and never for `USD`. International USD payments processed via Razorpay settle in INR; original transaction currency and INR settlement amounts are stored separately. Razorpay is a payment processor (not Merchant of Record); consult a tax advisor before live launch.

---

## Automated Testing

### Backend (pytest)
```powershell
cd backend
.\.venv\Scripts\pytest.exe -v
```

### Frontend (Vitest + TypeScript build)
```powershell
cd frontend
npm test
npm run build
```

---

## Deployment on Render

`render.yaml` deploys a single unified Python Web Service (serving the built React frontend, REST API, public client portals, and `/mcp` endpoint on one HTTPS domain) backed by Render Managed PostgreSQL:

1. Push this repository to GitHub.
2. In Render Dashboard, click **New → Blueprint** and connect the repository.
3. Fill in `PUBLIC_APP_URL`, `FRONTEND_URL`, `ALLOWED_HOSTS`, and Razorpay Test Mode keys.
4. Render builds `frontend/dist`, installs Python packages, runs `alembic upgrade head`, and starts `uvicorn app.main:app`.

---

## Security Notes
- Passwords hashed with `bcrypt` (cost 12); never stored in plaintext or browser storage.
- `HttpOnly`, `SameSite=Lax`, `Secure` (in production) session cookies with double-submit CSRF protection.
- Strict workspace isolation enforced on every REST and MCP query/mutation.
- Client portal tokens are 32-byte cryptographically random tokens verified via SHA-256 hash lookup, with instant revocation and regeneration.
- Rate limiting applied to auth, public portal reviews, and MCP endpoints.
