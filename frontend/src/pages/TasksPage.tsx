import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { CheckCircle2, CheckSquare, Circle, Trash2 } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { StatusBadge } from "@/components/common/Badge";
import { EmptyState } from "@/components/common/EmptyState";
import { SearchInput, Select } from "@/components/ui/FormPrimitives";
import { useToast } from "@/contexts/ToastContext";
import { apiRequest } from "@/services/api";
import { formatDate } from "@/lib/utils";
import type { Task } from "@/types";

export function TasksPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");

  const params = new URLSearchParams();
  if (statusFilter) params.set("status", statusFilter);
  if (search.trim()) params.set("search", search.trim());

  const { data: tasks = [], isLoading } = useQuery<Task[]>({
    queryKey: ["tasks", statusFilter, search],
    queryFn: () => apiRequest<Task[]>(`/api/tasks?${params.toString()}`),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiRequest(`/api/tasks/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiRequest(`/api/tasks/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
      toast("Task deleted", "info");
    },
  });

  return (
    <AppLayout
      title="Tasks"
      subtitle="Track deliverables and deadlines across all active projects."
      breadcrumb="Workspace / Tasks"
    >
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <div className="w-full sm:w-72">
          <SearchInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch("")}
            placeholder="Search tasks..."
            className="h-10"
          />
        </div>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-44 h-10">
          <option value="">All statuses</option>
          <option value="todo">To Do</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
        </Select>
      </div>

      {isLoading ? (
        <div className="cf-card p-8 text-center text-sm text-[#737789]">Loading tasks...</div>
      ) : !tasks.length ? (
        <EmptyState
          icon={<CheckSquare className="h-5 w-5" />}
          title="No tasks found"
          description="Open any project to add tasks, or ask Claude to add tasks via MCP."
        />
      ) : (
        <div className="cf-card divide-y divide-[#E8EAF0] dark:divide-slate-800">
          {tasks.map((t) => (
            <div key={t.id} className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[#F8F9FC]/60 dark:hover:bg-slate-800/30 transition">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() =>
                    updateMut.mutate({
                      id: t.id,
                      status: t.status === "completed" ? "todo" : "completed",
                    })
                  }
                  className="shrink-0"
                  aria-label="Toggle task completion"
                >
                  {t.status === "completed" ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  ) : (
                    <Circle className="h-5 w-5 text-[#737789]" />
                  )}
                </button>
                <div className="min-w-0">
                  <p className={`text-sm font-medium ${t.status === "completed" ? "line-through text-[#737789]" : ""}`}>
                    {t.title}
                  </p>
                  <p className="text-xs text-[#737789]">
                    <Link to={`/projects/${t.project_id}`} className="text-[#635BFF] hover:underline font-medium">
                      {t.project_name || "Project"}
                    </Link>{" "}
                    · Due {formatDate(t.due_date)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <StatusBadge status={t.priority} />
                <Select
                  value={t.status}
                  onChange={(e) => updateMut.mutate({ id: t.id, status: e.target.value })}
                  className="h-8 w-32 px-2.5 text-xs"
                >
                  <option value="todo">To Do</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                </Select>
                <button
                  type="button"
                  onClick={() => deleteMut.mutate(t.id)}
                  className="p-1.5 text-[#737789] hover:text-rose-600"
                  aria-label={`Delete ${t.title}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </AppLayout>
  );
}
