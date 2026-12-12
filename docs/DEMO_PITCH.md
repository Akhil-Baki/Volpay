# ClientFlow — 5-Minute Founder Pitch & Live Demo Script

> **Strict Rule**: Keep total recording under **5 minutes (<= 4:50 target)**. Do not fabricate customers, revenue, or testimonials. Present all financial figures as projections.

---

## 0:00 – 0:45 | Who You Are (45 sec)
- Introduce yourself as the founder of **ClientFlow**, your engineering/product background, and why you built this.
- Frame the core insight: freelancers and small agencies spend hours updating project trackers and chasing client approvals across scattered chats and emails.

## 0:45 – 1:15 | Your Best Work (30 sec)
- Share one concrete past project or achievement with real, verifiable numbers/proof (e.g., shipped product, users/impact, hackathon/engineering metric from your own portfolio).

## 1:15 – 2:15 | Why ClientFlow Will Win (1 min)
- **Target Customer**: Independent freelancers, designers, developers, consultants, and small agencies in India and globally.
- **Problem**: Chatting with Claude is great for planning a project, but the moment the chat ends, nothing stays live—there is no persistent task tracker, no client approval workflow, and no shareable client portal.
- **Why ClientFlow (and not just Claude)**:
  - **Zero AI inside**: ClientFlow pays $0 for AI inference. Customers connect their own Claude account via **remote MCP**.
  - Claude does the thinking; ClientFlow handles persistent workspaces, task/milestone tracking, role-based security, and **public client portals** that keep working after the chat ends.

## 2:15 – 4:15 | Live Claude-to-ClientFlow Demo (2 min)
Follow this exact sequence live on screen:
1. **Show ClientFlow Dashboard** (clean workspace, real KPIs).
2. **Open Claude** (already connected to `https://<your-domain>/mcp` with your scoped Bearer token).
3. **Prompt Claude**:
   > *"Create a project in ClientFlow called 'Mobile App Launch' for 'Nova Studios' due next month with high priority. Add 2 tasks: 'Design onboarding screens' and 'QA payment flow', submit 'Onboarding Prototype v1' for client approval, and publish the client portal link."*
4. **Show Claude invoking MCP tools** (`create_project`, `add_task`, `create_approval`, `publish_project`).
5. **Switch to ClientFlow Dashboard**: Refresh/view `Mobile App Launch` immediately persisted in the database, with Activity showing **Actor: Claude (MCP)**.
6. **Human Editing**: Click into the project, mark `"Design onboarding screens"` as **Completed**, and edit the project deadline—showing progress bar updating live.
7. **Public Client Portal**: Open the generated `/portal/<token>` URL in an **incognito window** (no login required), add feedback, and click **Approve Deliverable**.
8. **Back to Dashboard**: Show the approval status flipped to **Approved** and recorded in the Activity audit log.

## 4:15 – 5:00 | The Money & Roadmap (45 sec)
- **Unit Economics (Zero AI Cost)**: Because Claude runs on the customer's own plan, our marginal cost per workspace is pure web/database hosting (~₹15–₹25 / ~$0.25 per active paid workspace at scale on Render/PostgreSQL).
- **Pricing**:
  - **Starter**: ₹0 / $0 forever (2 active projects, 3 clients, Claude MCP included — product-led acquisition).
  - **Solo (Most Popular)**: ₹149/mo (₹1,499/yr) in India · $5.99/mo ($59.99/yr) internationally.
  - **Studio**: ₹399/mo (₹3,999/yr) in India · $14.99/mo ($149.99/yr) internationally.
- **First 100 Customers**: Launch in Indian & global freelancer/agency communities, Claude MCP directory listings, and viral "Powered by ClientFlow" footer on every shared client portal.
- **1-Year & 3-Year Projections** *(clearly stated as projections)*:
  - Year 1 target: 500 paid workspaces (~₹1.1L MRR / ~$1.5k–$3k MRR blended).
  - Year 3 target: 5,000+ studios with multi-seat workflows, invoicing integrations, and native OAuth MCP connectors.
