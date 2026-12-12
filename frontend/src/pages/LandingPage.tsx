import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  FolderKanban,
  Globe,
  History,
  Plug,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { BrandLogo } from "@/components/common/BrandLogo";
import { SubscriptionTierGrid } from "@/components/pricing/SubscriptionTierGrid";
import { useAuth } from "@/contexts/AuthContext";
import { apiRequest } from "@/services/api";
import type { Plan } from "@/types";

const FAQS = [
  {
    q: "Does ClientFlow use an internal AI API or charge me AI token fees?",
    a: "No. ClientFlow has zero internal AI inference and requires no AI API keys. You connect your own Claude account via the official Model Context Protocol (MCP). Claude does the thinking; ClientFlow stores your projects, tasks, approvals, and live client portals.",
  },
  {
    q: "Can I use ClientFlow without connecting Claude?",
    a: "Yes. Every workflow — projects, tasks, milestones, approvals, client portals, and billing — works directly from the ClientFlow web app even if Claude is never connected.",
  },
  {
    q: "Is Claude MCP included on the free Starter plan?",
    a: "Yes. All three plans (Starter, Solo, and Studio) include full remote Claude MCP integration, subject to each plan's project and client limits.",
  },
  {
    q: "How do clients review deliverables?",
    a: "Publish any project to generate a cryptographically secure shareable portal URL. Clients can open it in any browser without creating an account to track progress and approve or request changes on deliverables.",
  },
];

export function LandingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const { data: plans = [] } = useQuery<Plan[]>({
    queryKey: ["billing-plans"],
    queryFn: () => apiRequest<Plan[]>("/api/billing/plans"),
  });

  return (
    <div className="min-h-screen bg-[#F8F9FC] dark:bg-[#0B0D14] text-[#171923] dark:text-slate-100">
      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-[#E8EAF0] dark:border-slate-800 bg-white/85 dark:bg-[#0F121D]/85 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link to="/">
            <BrandLogo />
          </Link>
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#737789] dark:text-slate-400">
            <a href="#features" className="hover:text-[#171923] dark:hover:text-white transition">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-[#171923] dark:hover:text-white transition">
              How it works
            </a>
            <a href="#pricing" className="hover:text-[#171923] dark:hover:text-white transition">
              Pricing
            </a>
            <a href="#faq" className="hover:text-[#171923] dark:hover:text-white transition">
              FAQ
            </a>
          </nav>
          <div className="flex items-center gap-3">
            {user ? (
              <Link to="/dashboard" className="cf-btn-primary">
                Open Dashboard
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link to="/login" className="cf-btn-ghost text-[#171923] dark:text-slate-200">
                  Sign in
                </Link>
                <Link to="/register" className="cf-btn-primary">
                  Get started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="pt-20 pb-16 px-4 sm:px-6">
        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#E8EAF0] dark:border-slate-800 bg-white dark:bg-[#131622] px-3.5 py-1.5 text-xs font-medium text-[#635BFF] shadow-soft mb-6">
            <Plug className="h-3.5 w-3.5" />
            Built for Claude + Remote MCP — Zero internal AI fees
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-[#171923] dark:text-white leading-[1.12]">
            Your clients. Your projects. Under control.
          </h1>
          <p className="mt-5 text-lg text-[#737789] dark:text-slate-400 max-w-2xl mx-auto leading-relaxed">
            Manage projects, coordinate deliverables and keep clients updated. Use Claude to operate your entire
            workflow through ClientFlow.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5">
            <Link to="/register" className="cf-btn-primary px-6 py-3 text-sm">
              Get Started Free
              <ArrowRight className="h-4 w-4" />
            </Link>
            <a href="#how-it-works" className="cf-btn-secondary px-6 py-3 text-sm">
              See How It Works
            </a>
          </div>
        </div>

        {/* Clean product preview */}
        <div className="max-w-5xl mx-auto mt-14">
          <div className="rounded-[14px] border border-[#E8EAF0] dark:border-slate-800 bg-white dark:bg-[#131622] shadow-card overflow-hidden">
            <div className="border-b border-[#E8EAF0] dark:border-slate-800 px-5 py-3 flex items-center justify-between bg-[#F8F9FC] dark:bg-[#0F121D]">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                <span className="ml-3 text-xs font-medium text-[#737789]">ClientFlow Workspace + Remote MCP</span>
              </div>
              <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                MCP Connected
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-[#E8EAF0] dark:divide-slate-800">
              <div className="md:col-span-5 p-6 bg-[#F8F9FC]/60 dark:bg-[#0F121D]/60 space-y-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#635BFF]">
                  <Terminal className="h-3.5 w-3.5" />
                  1. You instruct Claude
                </div>
                <div className="rounded-[10px] border border-[#E8EAF0] dark:border-slate-800 bg-white dark:bg-[#131622] p-4 text-sm text-[#171923] dark:text-slate-200 leading-relaxed">
                  &ldquo;Create a Website Redesign project for ABC Technologies due in 2 weeks, add 3 key tasks,
                  submit the homepage mockup for approval, and publish the client portal.&rdquo;
                </div>
                <div className="space-y-2 text-xs text-[#737789]">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    <code>create_project</code> → persisted to PostgreSQL
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    <code>add_task</code> × 3 → synced to dashboard
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    <code>publish_project</code> → live client portal URL
                  </div>
                </div>
              </div>

              <div className="md:col-span-7 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#737789]">
                    2. Live in ClientFlow &amp; Client Portal
                  </span>
                  <span className="text-xs font-medium text-[#635BFF] inline-flex items-center gap-1">
                    portal/secure-token <ExternalLink className="h-3 w-3" />
                  </span>
                </div>
                <div className="rounded-[12px] border border-[#E8EAF0] dark:border-slate-800 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-sm">Website Redesign</p>
                      <p className="text-xs text-[#737789]">ABC Technologies · High priority</p>
                    </div>
                    <span className="rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-xs font-medium">
                      Active
                    </span>
                  </div>
                  <div>
                    <div className="flex justify-between text-xs text-[#737789] mb-1">
                      <span>Progress</span>
                      <span>67%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#EEF0FF] overflow-hidden">
                      <div className="h-full w-2/3 rounded-full bg-[#635BFF]" />
                    </div>
                  </div>
                  <div className="pt-2 border-t border-[#E8EAF0] dark:border-slate-800 flex items-center justify-between text-xs">
                    <span className="text-[#737789]">Deliverable: Homepage Mockups v1</span>
                    <span className="rounded-full bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 font-medium">
                      Pending Review
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="py-20 px-4 sm:px-6 border-t border-[#E8EAF0] dark:border-slate-800 bg-white dark:bg-[#10131E]">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <h2 className="text-3xl font-bold tracking-tight">How Claude + ClientFlow works</h2>
            <p className="mt-3 text-[#737789] dark:text-slate-400">
              Claude handles planning and drafting using your own Claude account. ClientFlow persists every operation,
              enforces permissions, and serves live portals to your clients.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                step: "01",
                title: "Connect Claude via MCP",
                desc: "Generate a scoped, revocable MCP token in Settings and add your workspace's /mcp endpoint to Claude.",
              },
              {
                step: "02",
                title: "Operate projects in plain English",
                desc: "Ask Claude to create projects, add tasks, schedule milestones, or prepare approval requests through 12 typed MCP tools.",
              },
              {
                step: "03",
                title: "Edit in dashboard & share live portals",
                desc: "Refine tasks in ClientFlow anytime and share a secure portal URL where clients approve deliverables without logging in.",
              },
            ].map((item) => (
              <div key={item.step} className="cf-card p-6">
                <span className="text-xs font-bold tracking-wider text-[#635BFF]">{item.step}</span>
                <h3 className="mt-2 text-base font-semibold">{item.title}</h3>
                <p className="mt-2 text-sm text-[#737789] dark:text-slate-400 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-20 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <h2 className="text-3xl font-bold tracking-tight">Built for serious client delivery</h2>
            <p className="mt-3 text-[#737789] dark:text-slate-400">
              Everything freelancers, studios, and agencies need to keep projects moving and clients aligned.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                icon: FolderKanban,
                title: "Projects, Tasks & Milestones",
                desc: "Track status, priorities, deadlines, and automatic progress calculation in table or card views.",
              },
              {
                icon: ShieldCheck,
                title: "Client Approval Workflows",
                desc: "Submit deliverables for review, capture structured client feedback, and track revision rounds.",
              },
              {
                icon: Globe,
                title: "Shareable Client Portals",
                desc: "Publish cryptographically secure portal URLs with zero client login friction and instant revocation.",
              },
              {
                icon: History,
                title: "Verified Activity Audit Log",
                desc: "See exactly what was created by Claude via MCP, edited by your team, or approved by clients.",
              },
            ].map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="cf-card p-6">
                  <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EEF0FF] dark:bg-[#635BFF]/15 text-[#635BFF]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-semibold">{f.title}</h3>
                  <p className="mt-2 text-sm text-[#737789] dark:text-slate-400 leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="py-20 px-4 sm:px-6 border-t border-[#E8EAF0] dark:border-slate-800 bg-white dark:bg-[#10131E]">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-3xl font-bold tracking-tight">Simple, transparent pricing</h2>
            <p className="mt-3 text-[#737789] dark:text-slate-400">
              Start free forever with Claude MCP included. Upgrade as your studio grows.
            </p>
          </div>
          {plans.length > 0 && (
            <SubscriptionTierGrid
              plans={plans}
              onSelectPlan={(plan) => {
                if (user) {
                  navigate(`/billing?plan=${plan.code}`);
                } else {
                  navigate("/register");
                }
              }}
            />
          )}
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="py-20 px-4 sm:px-6">
        <div className="max-w-3xl mx-auto">
          <h2 className="text-3xl font-bold tracking-tight text-center mb-10">Frequently asked questions</h2>
          <div className="space-y-4">
            {FAQS.map((item) => (
              <div key={item.q} className="cf-card p-6">
                <h3 className="text-base font-semibold">{item.q}</h3>
                <p className="mt-2 text-sm text-[#737789] dark:text-slate-400 leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#E8EAF0] dark:border-slate-800 bg-white dark:bg-[#10131E] py-10 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-[#737789]">
          <BrandLogo />
          <div className="flex items-center gap-6">
            <a href="#features" className="hover:text-[#171923] dark:hover:text-white">
              Features
            </a>
            <a href="#pricing" className="hover:text-[#171923] dark:hover:text-white">
              Pricing
            </a>
            <Link to="/login" className="hover:text-[#171923] dark:hover:text-white">
              Sign in
            </Link>
            <Link to="/register" className="hover:text-[#171923] dark:hover:text-white">
              Get started
            </Link>
          </div>
          <p className="text-xs">© {new Date().getFullYear()} ClientFlow. Zero internal AI inference.</p>
        </div>
      </footer>
    </div>
  );
}
