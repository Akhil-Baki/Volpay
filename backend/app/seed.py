"""Development-only seed script for ClientFlow.

Creates 'Akhil's Creative Studio' with sample clients, projects, tasks, milestones, and approvals.
NEVER run automatically in production. Seeded records are attributed to 'user' / 'system',
never falsely attributed to 'claude'.

Usage:
    python -m app.seed          # Seed if not present
    python -m app.seed --reset  # Wipe and re-seed dev database
"""

import argparse
from datetime import date, datetime, timedelta, timezone

from app.billing.catalog import sync_plan_catalog
from app.config import get_settings
from app.database import Base, SessionLocal, engine
from app.models import (
    Activity,
    Approval,
    Client,
    Milestone,
    Project,
    Subscription,
    Task,
    User,
    Workspace,
    WorkspaceMembership,
)
from app.security.auth import hash_password


def seed_dev_data(reset: bool = False) -> None:
    settings = get_settings()
    if settings.is_production:
        raise RuntimeError("Refusing to run development seed script in production environment.")

    if reset:
        Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        sync_plan_catalog(db)

        demo_email = "akhil@creativestudio.dev"
        existing = db.query(User).filter(User.email == demo_email).first()
        if existing and not reset:
            print(f"Demo user {demo_email} already exists. Use --reset to recreate.")
            return

        user = User(
            email=demo_email,
            hashed_password=hash_password("ClientFlow123!"),
            full_name="Akhil Verma",
            job_title="Founder & Design Director",
            onboarding_completed=True,
            onboarding_step=4,
        )
        db.add(user)
        db.flush()

        workspace = Workspace(
            name="Akhil's Creative Studio",
            slug="akhils-creative-studio",
            business_type="Design agency",
            website="https://akhilcreativestudio.example",
            billing_country="IN",
            owner_id=user.id,
        )
        db.add(workspace)
        db.flush()

        db.add(WorkspaceMembership(workspace_id=workspace.id, user_id=user.id, role="owner"))

        # Use Solo plan in local dev seed so all 3 sample projects are visible
        db.add(
            Subscription(
                workspace_id=workspace.id,
                plan_code="solo",
                status="active",
                currency="INR",
                interval="monthly",
                amount_minor=14900,
                provider="none",
                current_period_start=datetime.now(timezone.utc),
                current_period_end=datetime.now(timezone.utc) + timedelta(days=30),
            )
        )

        # Sample clients
        abc = Client(
            workspace_id=workspace.id,
            name="ABC Technologies",
            email="product@abctech.example",
            company="ABC Technologies Pvt Ltd",
            contact_info="+91 98765 00001",
            notes="Key B2B SaaS retainer client. Weekly review calls on Thursdays.",
        )
        nova = Client(
            workspace_id=workspace.id,
            name="Nova Studios",
            email="hello@novastudios.example",
            company="Nova Studios",
            contact_info="+91 98765 00002",
            notes="Brand refresh ahead of Series A announcement.",
        )
        urbannest = Client(
            workspace_id=workspace.id,
            name="UrbanNest",
            email="founders@urbannest.example",
            company="UrbanNest Interiors",
            contact_info="+91 98765 00003",
            notes="Direct-to-consumer furniture e-commerce redesign.",
        )
        db.add_all([abc, nova, urbannest])
        db.flush()

        today = date.today()

        # Sample projects
        p1 = Project(
            workspace_id=workspace.id,
            client_id=abc.id,
            name="Website Redesign",
            description="Complete marketing site and pricing page redesign with design system handoff.",
            status="active",
            priority="high",
            start_date=today - timedelta(days=10),
            deadline=today + timedelta(days=14),
        )
        p2 = Project(
            workspace_id=workspace.id,
            client_id=nova.id,
            name="Brand Identity",
            description="Visual identity system, typography guidelines, and social media launch kit.",
            status="active",
            priority="medium",
            start_date=today - timedelta(days=5),
            deadline=today + timedelta(days=21),
        )
        p3 = Project(
            workspace_id=workspace.id,
            client_id=urbannest.id,
            name="E-commerce UI Design",
            description="Mobile-first storefront, product configurator, and streamlined checkout UX.",
            status="planning",
            priority="urgent",
            start_date=today,
            deadline=today + timedelta(days=30),
        )
        db.add_all([p1, p2, p3])
        db.flush()

        # Tasks
        db.add_all(
            [
                Task(
                    workspace_id=workspace.id,
                    project_id=p1.id,
                    title="Finalize homepage wireframe & information architecture",
                    status="completed",
                    priority="high",
                    due_date=today - timedelta(days=2),
                ),
                Task(
                    workspace_id=workspace.id,
                    project_id=p1.id,
                    title="Design responsive pricing comparison section",
                    status="in_progress",
                    priority="high",
                    due_date=today + timedelta(days=3),
                ),
                Task(
                    workspace_id=workspace.id,
                    project_id=p1.id,
                    title="Prepare Figma component tokens for engineering handoff",
                    status="todo",
                    priority="medium",
                    due_date=today + timedelta(days=8),
                ),
                Task(
                    workspace_id=workspace.id,
                    project_id=p2.id,
                    title="Deliver 3 logo concepts and color palette options",
                    status="completed",
                    priority="medium",
                    due_date=today - timedelta(days=1),
                ),
                Task(
                    workspace_id=workspace.id,
                    project_id=p2.id,
                    title="Compile brand guidelines PDF",
                    status="in_progress",
                    priority="medium",
                    due_date=today + timedelta(days=6),
                ),
                Task(
                    workspace_id=workspace.id,
                    project_id=p3.id,
                    title="Audit current checkout drop-off analytics",
                    status="todo",
                    priority="urgent",
                    due_date=today - timedelta(days=1),  # 1 overdue task for realistic KPI
                ),
            ]
        )

        # Milestones
        db.add_all(
            [
                Milestone(
                    workspace_id=workspace.id,
                    project_id=p1.id,
                    title="Discovery & Wireframes Approved",
                    description="Sitemap, hero narrative, and low-fidelity wireframes signed off.",
                    due_date=today - timedelta(days=2),
                    status="completed",
                    completed_at=datetime.now(timezone.utc) - timedelta(days=2),
                ),
                Milestone(
                    workspace_id=workspace.id,
                    project_id=p1.id,
                    title="High-Fidelity Visual Design",
                    description="Desktop and mobile designs for all core pages.",
                    due_date=today + timedelta(days=7),
                    status="pending",
                ),
                Milestone(
                    workspace_id=workspace.id,
                    project_id=p2.id,
                    title="Logo & Typography Lock",
                    description="Final primary mark and brand typeface selection.",
                    due_date=today + timedelta(days=5),
                    status="pending",
                ),
            ]
        )

        # Approvals
        db.add_all(
            [
                Approval(
                    workspace_id=workspace.id,
                    project_id=p1.id,
                    client_id=abc.id,
                    title="Homepage & Pricing Visual Mockups v1",
                    description="Desktop & mobile high-fidelity designs ready for client review.",
                    status="pending_review",
                    submitted_at=datetime.now(timezone.utc) - timedelta(hours=6),
                ),
                Approval(
                    workspace_id=workspace.id,
                    project_id=p2.id,
                    client_id=nova.id,
                    title="Primary Brand Mark & Color System",
                    description="Three refined brand directions with light/dark usage examples.",
                    status="pending_review",
                    submitted_at=datetime.now(timezone.utc) - timedelta(days=1),
                ),
            ]
        )

        # Activities (honestly attributed to user/system, never falsely to claude)
        db.add_all(
            [
                Activity(
                    workspace_id=workspace.id,
                    project_id=p1.id,
                    actor="Akhil Verma",
                    actor_type="user",
                    action_type="project.created",
                    description="Created project 'Website Redesign' for ABC Technologies",
                ),
                Activity(
                    workspace_id=workspace.id,
                    project_id=p1.id,
                    actor="Akhil Verma",
                    actor_type="user",
                    action_type="approval.created",
                    description="Submitted deliverable 'Homepage & Pricing Visual Mockups v1' for review",
                ),
                Activity(
                    workspace_id=workspace.id,
                    project_id=p2.id,
                    actor="Akhil Verma",
                    actor_type="user",
                    action_type="project.created",
                    description="Created project 'Brand Identity' for Nova Studios",
                ),
            ]
        )

        db.commit()
        print("Seeded ClientFlow dev data successfully.")
        print("  Demo login: akhil@creativestudio.dev / ClientFlow123!")
    finally:
        db.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed ClientFlow development database")
    parser.add_argument("--reset", action="store_true", help="Drop and recreate all tables before seeding")
    args = parser.parse_args()
    seed_dev_data(reset=args.reset)
