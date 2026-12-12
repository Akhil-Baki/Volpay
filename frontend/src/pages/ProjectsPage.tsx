import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { Archive, Calendar, FolderKanban, Globe, LayoutGrid, List, Plus, Trash2 } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { StatusBadge } from "@/components/common/Badge";
import { EmptyState, SkeletonCard } from "@/components/common/EmptyState";
import { Modal } from "@/components/common/Modal";
import { FormField, Input, SearchInput, Select, Textarea } from "@/components/ui/FormPrimitives";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { apiRequest } from "@/services/api";
import { formatDate } from "@/lib/utils";
import type { Client, Project } from "@/types";

const CARD_ACCENTS = [
  "bg-[#635BFF]",
  "bg-emerald-500",
  "bg-sky-500",
  "bg-amber-500",
  "bg-violet-500",
];

const PRIORITY_RANK: Record<string, number> = { urgent: 4, high: 3, medium: 2, low: 1 };

export function ProjectsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();

  const [view, setView] = useState<"cards" | "table">("cards");
  const [search, setSearch] = useState(searchParams.get("q") || "");
  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [sortBy, setSortBy] = useState<"updated" | "deadline" | "priority" | "name">("updated");
  const [modalOpen, setModalOpen] = useState(searchParams.get("new") === "1");

  // Create form state
  const [name, setName] = useState("");
  const [clientId, setClientId] = useState("");
  const [clientName, setClientName] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState("");
  const [deadline, setDeadline] = useState("");
  const [priority, setPriority] = useState<"low" | "medium" | "high" | "urgent">("medium");
  const [status, setStatus] = useState<"planning" | "active" | "on_hold" | "completed" | "archived">("active");

  useEffect(() => {
    if (searchParams.get("new") === "1") {
      setModalOpen(true);
      searchParams.delete("new");
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const queryStr = new URLSearchParams();
  if (statusFilter) queryStr.set("status", statusFilter);
  if (priorityFilter) queryStr.set("priority", priorityFilter);
  if (search.trim()) queryStr.set("search", search.trim());

  const { data: rawProjects = [], isLoading } = useQuery<Project[]>({
    queryKey: ["projects", statusFilter, priorityFilter, search],
    queryFn: () => apiRequest<Project[]>(`/api/projects?${queryStr.toString()}`),
  });

  const projects = useMemo(() => {
    const copy = [...rawProjects];
    if (sortBy === "name") copy.sort((a, b) => a.name.localeCompare(b.name));
    else if (sortBy === "priority") copy.sort((a, b) => (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0));
    else if (sortBy === "deadline") {
      copy.sort((a, b) => (a.deadline || "9999-12-31").localeCompare(b.deadline || "9999-12-31"));
    }
    return copy;
  }, [rawProjects, sortBy]);

  const { data: clients = [] } = useQuery<Client[]>({
    queryKey: ["clients"],
    queryFn: () => apiRequest<Client[]>("/api/clients"),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest<Project>("/api/projects", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          client_id: clientId || null,
          client_name: !clientId && clientName.trim() ? clientName.trim() : null,
          description: description.trim() || null,
          start_date: startDate || null,
          deadline: deadline || null,
          priority,
          status,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      toast("Project created", "success");
      setModalOpen(false);
      setName("");
      setClientId("");
      setClientName("");
      setDescription("");
      setStartDate("");
      setDeadline("");
    },
    onError: (err: any) => toast(err?.message || "Could not create project", "error"),
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/api/projects/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "archived" }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
      toast("Project archived", "info");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/api/projects/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
      toast("Project deleted", "info");
    },
    onError: (err: any) => toast(err?.message || "Failed to delete project", "error"),
  });

  function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    createMutation.mutate();
  }

  const ownerInitials = (user?.full_name || "U")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase())
    .join("");

  return (
    <AppLayout
      title="Projects"
      subtitle="Manage deliverables, milestones, deadlines, and shareable client portals."
      breadcrumb="Workspace / Projects"
      primaryAction={
        <button type="button" onClick={() => setModalOpen(true)} className="cf-btn-primary h-9 py-0 px-3.5 text-xs sm:text-sm">
          <Plus className="h-4 w-4" />
          New Project
        </button>
      }
    >
      {/* Filters Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-6">
        <div className="flex flex-wrap flex-1 items-center gap-3">
          <div className="w-full sm:w-64">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch("")}
              placeholder="Search projects..."
              className="h-10"
            />
          </div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-36 h-10">
            <option value="">All statuses</option>
            <option value="planning">Planning</option>
            <option value="active">Active</option>
            <option value="on_hold">On Hold</option>
            <option value="completed">Completed</option>
            <option value="archived">Archived</option>
          </Select>
          <Select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="w-36 h-10">
            <option value="">All priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </Select>
          <Select value={sortBy} onChange={(e) => setSortBy(e.target.value as any)} className="w-40 h-10">
            <option value="updated">Sort: Recent</option>
            <option value="deadline">Sort: Deadline</option>
            <option value="priority">Sort: Priority</option>
            <option value="name">Sort: Name</option>
          </Select>
        </div>

        <div className="inline-flex self-start rounded-[10px] border border-[#E8EAF0] dark:border-slate-700 bg-white dark:bg-[#131622] p-1">
          <button
            type="button"
            onClick={() => setView("cards")}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 transition ${
              view === "cards" ? "bg-[#EEF0FF] text-[#635BFF] dark:bg-[#635BFF]/20 dark:text-indigo-300" : "text-[#737789]"
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" /> Cards
          </button>
          <button
            type="button"
            onClick={() => setView("table")}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 transition ${
              view === "table" ? "bg-[#EEF0FF] text-[#635BFF] dark:bg-[#635BFF]/20 dark:text-indigo-300" : "text-[#737789]"
            }`}
          >
            <List className="h-3.5 w-3.5" /> Table
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <SkeletonCard className="h-44" />
          <SkeletonCard className="h-44" />
          <SkeletonCard className="h-44" />
        </div>
      ) : !projects.length ? (
        <EmptyState
          icon={<FolderKanban className="h-5 w-5" />}
          title="No projects found"
          description="Create a new project or ask Claude to set up a project via ClientFlow MCP."
          action={
            <button type="button" onClick={() => setModalOpen(true)} className="cf-btn-primary">
              <Plus className="h-4 w-4" /> Create Project
            </button>
          }
        />
      ) : view === "cards" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {projects.map((p, idx) => (
            <div
              key={p.id}
              className="cf-card relative overflow-hidden p-5 flex flex-col justify-between hover:border-[#635BFF]/40 hover:shadow-card transition"
            >
              <div className={`absolute inset-x-0 top-0 h-1 ${CARD_ACCENTS[idx % CARD_ACCENTS.length]}`} />
              <div className="pt-1">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-1.5">
                    <StatusBadge status={p.status} />
                    <StatusBadge status={p.priority} />
                  </div>
                  {p.portal_url && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF0FF] dark:bg-[#635BFF]/20 px-2 py-0.5 text-[10px] font-semibold text-[#635BFF] dark:text-indigo-300">
                      <Globe className="h-2.5 w-2.5" /> Portal Live
                    </span>
                  )}
                </div>

                <Link
                  to={`/projects/${p.id}`}
                  className="text-base font-semibold text-[#171923] dark:text-white hover:text-[#635BFF] transition"
                >
                  {p.name}
                </Link>
                <p className="mt-0.5 text-xs font-medium text-[#737789]">{p.client_name || "Unassigned client"}</p>
                {p.description && (
                  <p className="mt-2.5 text-sm text-[#737789] dark:text-slate-400 line-clamp-2">{p.description}</p>
                )}
              </div>

              <div className="mt-5 space-y-3">
                <div>
                  <div className="flex justify-between text-xs text-[#737789] mb-1.5">
                    <span>
                      {p.completed_task_count}/{p.task_count} tasks · {p.milestone_count} milestones
                    </span>
                    <span className="font-semibold text-[#171923] dark:text-white">{p.progress}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#EEF0FF] dark:bg-slate-800 overflow-hidden">
                    <div className="h-full rounded-full bg-[#635BFF]" style={{ width: `${p.progress}%` }} />
                  </div>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-[#E8EAF0] dark:border-slate-800 text-xs text-[#737789]">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    {formatDate(p.deadline)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span
                      title={user?.full_name || "Owner"}
                      className="flex h-6 w-6 items-center justify-center rounded-full bg-[#EEF0FF] dark:bg-[#635BFF]/20 text-[10px] font-semibold text-[#635BFF]"
                    >
                      {ownerInitials}
                    </span>
                    {p.status !== "archived" && (
                      <button
                        type="button"
                        onClick={() => archiveMutation.mutate(p.id)}
                        className="p-1 text-[#737789] hover:text-[#635BFF] transition"
                        title="Archive project"
                        aria-label={`Archive ${p.name}`}
                      >
                        <Archive className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Delete project "${p.name}"?`)) deleteMutation.mutate(p.id);
                      }}
                      className="p-1 text-[#737789] hover:text-rose-600 transition"
                      aria-label={`Delete ${p.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="cf-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E8EAF0] dark:border-slate-800 bg-[#F8F9FC] dark:bg-[#0F121D] text-xs uppercase text-[#737789]">
              <tr>
                <th className="px-5 py-3 font-semibold">Project</th>
                <th className="px-5 py-3 font-semibold">Client</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 font-semibold">Priority</th>
                <th className="px-5 py-3 font-semibold">Progress</th>
                <th className="px-5 py-3 font-semibold">Deadline</th>
                <th className="px-5 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EAF0] dark:divide-slate-800">
              {projects.map((p) => (
                <tr key={p.id} className="hover:bg-[#F8F9FC] dark:hover:bg-slate-800/40">
                  <td className="px-5 py-3.5 font-medium">
                    <Link to={`/projects/${p.id}`} className="hover:text-[#635BFF]">
                      {p.name}
                    </Link>
                  </td>
                  <td className="px-5 py-3.5 text-[#737789]">{p.client_name || "—"}</td>
                  <td className="px-5 py-3.5">
                    <StatusBadge status={p.status} />
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusBadge status={p.priority} />
                  </td>
                  <td className="px-5 py-3.5">{p.progress}%</td>
                  <td className="px-5 py-3.5 text-[#737789]">{formatDate(p.deadline)}</td>
                  <td className="px-5 py-3.5 text-right space-x-3">
                    <Link to={`/projects/${p.id}`} className="text-xs font-medium text-[#635BFF] hover:underline">
                      Open
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Delete project "${p.name}"?`)) deleteMutation.mutate(p.id);
                      }}
                      className="text-xs text-rose-600 hover:underline"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* New Project Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="New Project"
        description="Create a project in your workspace. Subscription limits are enforced automatically."
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <FormField label="Project Name *">
            <Input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Website Redesign"
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Existing Client">
              <Select value={clientId} onChange={(e) => setClientId(e.target.value)}>
                <option value="">Select or type new →</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Or New Client Name">
              <Input
                type="text"
                disabled={Boolean(clientId)}
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="ABC Technologies"
              />
            </FormField>
          </div>

          <FormField label="Description">
            <Textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Scope, key deliverables, and goals..."
            />
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Start Date">
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </FormField>
            <FormField label="Deadline">
              <Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
            </FormField>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Priority">
              <Select value={priority} onChange={(e) => setPriority(e.target.value as any)}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </FormField>
            <FormField label="Status">
              <Select value={status} onChange={(e) => setStatus(e.target.value as any)}>
                <option value="planning">Planning</option>
                <option value="active">Active</option>
                <option value="on_hold">On Hold</option>
                <option value="completed">Completed</option>
              </Select>
            </FormField>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="cf-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={createMutation.isPending} className="cf-btn-primary">
              {createMutation.isPending ? "Creating..." : "Create Project"}
            </button>
          </div>
        </form>
      </Modal>
    </AppLayout>
  );
}
