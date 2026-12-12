import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity as ActivityIcon, Terminal, UserCheck, User as UserIcon } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { EmptyState } from "@/components/common/EmptyState";
import { Select } from "@/components/ui/FormPrimitives";
import { apiRequest } from "@/services/api";
import { formatRelativeTime } from "@/lib/utils";
import type { Activity, Project } from "@/types";

export function ActivityPage() {
  const [actorType, setActorType] = useState("");
  const [projectId, setProjectId] = useState("");

  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ["projects"],
    queryFn: () => apiRequest<Project[]>("/api/projects"),
  });

  const params = new URLSearchParams();
  if (actorType) params.set("actor_type", actorType);
  if (projectId) params.set("project_id", projectId);

  const { data: activities = [], isLoading } = useQuery<Activity[]>({
    queryKey: ["activity", actorType, projectId],
    queryFn: () => apiRequest<Activity[]>(`/api/activity?${params.toString()}`),
  });

  return (
    <AppLayout
      title="Activity"
      subtitle="Audit trail of every workspace action by your team, Claude via MCP, and clients."
      breadcrumb="Workspace / Activity"
    >
      <div className="flex flex-wrap gap-3 mb-6">
        <Select value={actorType} onChange={(e) => setActorType(e.target.value)} className="w-48 h-10">
          <option value="">All actors</option>
          <option value="claude">Claude (MCP)</option>
          <option value="user">Team Users</option>
          <option value="client">Clients</option>
          <option value="system">System</option>
        </Select>

        <Select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="w-56 h-10">
          <option value="">All projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </div>

      {isLoading ? (
        <div className="cf-card p-8 text-center text-sm text-[#737789]">Loading activity...</div>
      ) : !activities.length ? (
        <EmptyState
          icon={<ActivityIcon className="h-5 w-5" />}
          title="No activity recorded"
          description="Actions performed in the dashboard, through Claude MCP, or on client portals appear here."
        />
      ) : (
        <div className="cf-card divide-y divide-[#E8EAF0] dark:divide-slate-800">
          {activities.map((a) => (
            <div key={a.id} className="px-5 py-4 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <span
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                    a.actor_type === "claude"
                      ? "bg-[#EEF0FF] text-[#635BFF] dark:bg-[#635BFF]/20"
                      : a.actor_type === "client"
                        ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50"
                        : "bg-slate-100 text-[#737789] dark:bg-slate-800"
                  }`}
                >
                  {a.actor_type === "claude" ? (
                    <Terminal className="h-4 w-4" />
                  ) : a.actor_type === "client" ? (
                    <UserCheck className="h-4 w-4" />
                  ) : (
                    <UserIcon className="h-4 w-4" />
                  )}
                </span>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-semibold">{a.actor}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                        a.actor_type === "claude"
                          ? "bg-[#EEF0FF] text-[#635BFF] dark:bg-[#635BFF]/20 dark:text-indigo-300"
                          : "bg-[#F8F9FC] dark:bg-slate-800 border border-[#E8EAF0] dark:border-slate-700 text-[#737789]"
                      }`}
                    >
                      {a.actor_type}
                    </span>
                    {a.project_name && <span className="text-xs font-medium text-[#635BFF]">· {a.project_name}</span>}
                  </div>
                  <p className="text-sm text-[#737789] dark:text-slate-400">{a.description}</p>
                </div>
              </div>
              <span className="text-xs text-[#737789] whitespace-nowrap">{formatRelativeTime(a.created_at)}</span>
            </div>
          ))}
        </div>
      )}
    </AppLayout>
  );
}
