import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Clock,
  FolderKanban,
  Layers,
  Plug,
  Plus,
  ShieldCheck,
  Terminal,
  UserCheck,
  User as UserIcon,
} from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { StatusBadge } from "@/components/common/Badge";
import { EmptyState, SkeletonCard } from "@/components/common/EmptyState";
import { useAuth } from "@/contexts/AuthContext";
import { apiRequest } from "@/services/api";
import { formatDate, formatRelativeTime, getGreeting } from "@/lib/utils";
import type { DashboardSummary } from "@/types";

const ACCENT_BARS = [
  "bg-[#635BFF]",
  "bg-emerald-500",
  "bg-sky-500",
  "bg-amber-500",
  "bg-violet-500",
  "bg-rose-500",
];

function ActorAvatar({ actorType }: { actorType: string }) {
  if (actorType === "claude") {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#EEF0FF] dark:bg-[#635BFF]/20 text-[#635BFF]">
        <Terminal className="h-3.5 w-3.5" />
      </span>
    );
  }
  if (actorType === "client") {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600">
        <UserCheck className="h-3.5 w-3.5" />
      </span>
    );
  }
  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-[#737789]">
      <UserIcon className="h-3.5 w-3.5" />
    </span>
  );
}

export function DashboardPage() {
  const { user, workspace } = useAuth();
  const firstName = user?.full_name?.split(" ")[0] || "there";
  const ownerInitials = (user?.full_name || "U")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase())
    .join("");

  const { data, isLoading, error } = useQuery<DashboardSummary>({
    queryKey: ["dashboard-summary"],
    queryFn: () => apiRequest<DashboardSummary>("/api/dashboard/summary"),
  });

  return (
    <AppLayout title="Overview" breadcrumb="Workspace / Overview">
      {error && (
        <div className="mb-6 rounded-[12px] border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          Failed to load dashboard data. Please refresh.
        </div>
      )}

      {/* A. Subtle Lavender/Blue Welcome Banner */}
      <section className="relative overflow-hidden rounded-[14px] border border-[#E8EAF0] dark:border-slate-800 bg-gradient-to-r from-[#EEF0FF]/80 via-white to-[#EFF6FF]/80 dark:from-[#635BFF]/15 dark:via-[#131622] dark:to-[#0F172A] p-6 sm:p-7 mb-7 shadow-soft">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/80 dark:bg-slate-900/60 border border-[#E8EAF0] dark:border-slate-700 px-3 py-1 text-[11px] font-medium text-[#635BFF] dark:text-indigo-300 mb-3">
              <Plug className="h-3 w-3" />
              {workspace?.name || "ClientFlow Workspace"}
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-[#171923] dark:text-white">
              {getGreeting()}, {firstName}.
            </h2>
            <p className="mt-1 text-sm text-[#737789] dark:text-slate-400">
              Here&apos;s what&apos;s happening across your workspace.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <Link to="/settings" className="cf-btn-secondary">
              <Terminal className="h-4 w-4 text-[#635BFF]" />
              Connect Claude
            </Link>
            <Link to="/projects?new=1" className="cf-btn-primary">
              <Plus className="h-4 w-4" />
              New Project
            </Link>
          </div>
        </div>
      </section>

      {/* B. Four Visually Distinct KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {isLoading ? (
          <>
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </>
        ) : (
          [
            {
              label: "Total Projects",
              helper: "Across all workspace statuses",
              value: data?.total_projects ?? 0,
              icon: Layers,
              cardBg: "bg-white dark:bg-[#131622]",
              iconBg: "bg-[#EEF0FF] text-[#635BFF] dark:bg-[#635BFF]/20 dark:text-indigo-300",
              borderAccent: "border-t-2 border-t-[#635BFF]",
            },
            {
              label: "Active Projects",
              helper: "Planning, active, or on hold",
              value: data?.active_projects ?? 0,
              icon: FolderKanban,
              cardBg: "bg-gradient-to-b from-emerald-50/40 to-white dark:from-emerald-950/20 dark:to-[#131622]",
              iconBg: "bg-emerald-100/80 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
              borderAccent: "border-t-2 border-t-emerald-500",
            },
            {
              label: "Pending Approvals",
              helper: "Waiting for client review",
              value: data?.pending_approvals_count ?? 0,
              icon: ShieldCheck,
              cardBg: "bg-gradient-to-b from-amber-50/50 to-white dark:from-amber-950/20 dark:to-[#131622]",
              iconBg: "bg-amber-100/80 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
              borderAccent: "border-t-2 border-t-amber-500",
            },
            {
              label: "Overdue Tasks",
              helper: "Past due date and open",
              value: data?.overdue_tasks_count ?? 0,
              icon: AlertTriangle,
              cardBg: "bg-gradient-to-b from-rose-50/40 to-white dark:from-rose-950/20 dark:to-[#131622]",
              iconBg: "bg-rose-100/80 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
              borderAccent: "border-t-2 border-t-rose-500",
            },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div
                key={kpi.label}
                className={`cf-card ${kpi.cardBg} ${kpi.borderAccent} p-5 flex flex-col justify-between gap-3`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[#737789] dark:text-slate-400">
                    {kpi.label}
                  </span>
                  <div className={`flex h-9 w-9 items-center justify-center rounded-[10px] ${kpi.iconBg}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                </div>
                <div>
                  <p className="text-3xl font-bold tracking-tight text-[#171923] dark:text-white">{kpi.value}</p>
                  <p className="mt-1 text-xs text-[#737789] dark:text-slate-400">{kpi.helper}</p>
                </div>
              </div>
            );
          })
        )}
      </section>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Recent Projects + Pending Approvals */}
        <div className="lg:col-span-7 space-y-6">
          {/* C. Recent Projects */}
          <div className="cf-card p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-semibold">Recent Projects</h2>
                <p className="text-xs text-[#737789]">Progress calculated from tasks and milestones</p>
              </div>
              <Link
                to="/projects"
                className="text-xs font-medium text-[#635BFF] hover:underline inline-flex items-center gap-1"
              >
                View all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {isLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <SkeletonCard className="h-36" />
                <SkeletonCard className="h-36" />
              </div>
            ) : !data?.recent_projects?.length ? (
              <EmptyState
                icon={<FolderKanban className="h-5 w-5" />}
                title="No projects yet"
                description="Create your first project or ask Claude to set one up via MCP."
                action={
                  <Link to="/projects?new=1" className="cf-btn-primary">
                    New Project
                  </Link>
                }
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {data.recent_projects.slice(0, 4).map((project, idx) => (
                  <Link
                    key={project.id}
                    to={`/projects/${project.id}`}
                    className="group relative overflow-hidden rounded-[12px] border border-[#E8EAF0] dark:border-slate-800 bg-[#F8F9FC]/60 dark:bg-[#0F121D] p-4 hover:bg-white dark:hover:bg-[#161A29] hover:border-[#635BFF]/40 transition"
                  >
                    <div className={`absolute inset-x-0 top-0 h-1 ${ACCENT_BARS[idx % ACCENT_BARS.length]}`} />
                    <div className="flex items-start justify-between gap-2 pt-1">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#171923] dark:text-white truncate group-hover:text-[#635BFF] transition">
                          {project.name}
                        </p>
                        <p className="text-xs text-[#737789] truncate mt-0.5">
                          {project.client_name || "No client assigned"}
                        </p>
                      </div>
                      <StatusBadge status={project.status} />
                    </div>

                    <div className="mt-4">
                      <div className="flex justify-between text-xs text-[#737789] mb-1.5">
                        <span>
                          {project.completed_task_count}/{project.task_count} tasks
                        </span>
                        <span className="font-semibold text-[#171923] dark:text-white">{project.progress}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#E8EAF0] dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#635BFF] transition-all"
                          style={{ width: `${project.progress}%` }}
                        />
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-[#E8EAF0] dark:border-slate-800 flex items-center justify-between text-xs text-[#737789]">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatDate(project.deadline)}
                      </span>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={project.priority} />
                        <span
                          title={user?.full_name || "Owner"}
                          className="flex h-6 w-6 items-center justify-center rounded-full bg-[#EEF0FF] dark:bg-[#635BFF]/20 text-[10px] font-semibold text-[#635BFF]"
                        >
                          {ownerInitials}
                        </span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* F. Pending Approvals */}
          <div className="cf-card overflow-hidden border-l-4 border-l-amber-400">
            <div className="px-5 py-4 border-b border-[#E8EAF0] dark:border-slate-800 flex items-center justify-between bg-amber-50/30 dark:bg-amber-950/10">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-amber-600" />
                <h2 className="text-sm font-semibold">Pending Client Approvals</h2>
              </div>
              <Link to="/approvals" className="text-xs font-medium text-[#635BFF] hover:underline">
                Manage approvals
              </Link>
            </div>
            {!data?.pending_approvals?.length ? (
              <p className="px-5 py-8 text-center text-sm text-[#737789]">
                All submitted deliverables have been reviewed.
              </p>
            ) : (
              <div className="divide-y divide-[#E8EAF0] dark:divide-slate-800">
                {data.pending_approvals.map((app) => (
                  <Link
                    key={app.id}
                    to={`/projects/${app.project_id}`}
                    className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-[#F8F9FC] dark:hover:bg-slate-800/40 transition"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{app.title}</p>
                      <p className="text-xs text-[#737789] mt-0.5">
                        {app.project_name} · {app.client_name || "Client"} · Submitted {formatDate(app.submitted_at)}
                      </p>
                    </div>
                    <StatusBadge status={app.status} />
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Upcoming Deadlines & Activity Timeline */}
        <div className="lg:col-span-5 space-y-6">
          {/* D. Upcoming Deadlines */}
          <div className="cf-card p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold">Upcoming Deadlines</h2>
              <Link to="/tasks" className="text-xs font-medium text-[#635BFF] hover:underline">
                All tasks
              </Link>
            </div>
            {!data?.upcoming_deadlines?.length ? (
              <p className="py-6 text-center text-sm text-[#737789]">No upcoming task deadlines.</p>
            ) : (
              <div className="space-y-3">
                {data.upcoming_deadlines.slice(0, 5).map((task) => (
                  <Link
                    key={task.id}
                    to={`/projects/${task.project_id}`}
                    className="flex items-center justify-between gap-3 rounded-[10px] border border-[#E8EAF0] dark:border-slate-800 bg-[#F8F9FC]/60 dark:bg-[#0F121D] px-3.5 py-2.5 hover:border-[#635BFF]/40 transition"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{task.title}</p>
                      <p className="text-xs text-[#737789] flex items-center gap-1.5 mt-0.5">
                        <Clock className="h-3 w-3 text-[#635BFF]" />
                        {formatDate(task.due_date)} · {task.project_name}
                      </p>
                    </div>
                    <StatusBadge status={task.status} />
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* E. Recent Activity Timeline */}
          <div className="cf-card p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold">Recent Activity</h2>
              <Link to="/activity" className="text-xs font-medium text-[#635BFF] hover:underline">
                Full log
              </Link>
            </div>
            {!data?.recent_activity?.length ? (
              <p className="py-6 text-center text-sm text-[#737789]">No recorded activity yet.</p>
            ) : (
              <div className="space-y-4">
                {data.recent_activity.slice(0, 6).map((act) => (
                  <div key={act.id} className="flex items-start gap-3">
                    <ActorAvatar actorType={act.actor_type} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-semibold text-[#171923] dark:text-slate-100 truncate">
                            {act.actor}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                              act.actor_type === "claude"
                                ? "bg-[#EEF0FF] text-[#635BFF] dark:bg-[#635BFF]/20 dark:text-indigo-300"
                                : act.actor_type === "client"
                                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                                  : "bg-slate-100 text-[#737789] dark:bg-slate-800"
                            }`}
                          >
                            {act.actor_type}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#737789] whitespace-nowrap">
                          {formatRelativeTime(act.created_at)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#737789] dark:text-slate-400 leading-relaxed">
                        {act.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
