import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Copy,
  Edit3,
  ExternalLink,
  Globe,
  Plus,
  RefreshCw,
  ShieldOff,
  Trash2,
} from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { StatusBadge } from "@/components/common/Badge";
import { Modal } from "@/components/common/Modal";
import { SkeletonCard } from "@/components/common/EmptyState";
import { FormField, Input, Select, Textarea } from "@/components/ui/FormPrimitives";
import { useToast } from "@/contexts/ToastContext";
import { apiRequest } from "@/services/api";
import { formatDate, formatRelativeTime } from "@/lib/utils";
import type { Milestone, Portal, ProjectDetail, Task } from "@/types";

type Tab = "overview" | "tasks" | "milestones" | "approvals" | "activity";

export function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [tab, setTab] = useState<Tab>("overview");
  const [editOpen, setEditOpen] = useState(false);

  // Quick-add states
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDue, setTaskDue] = useState("");
  const [taskPriority, setTaskPriority] = useState("medium");

  const [milestoneTitle, setMilestoneTitle] = useState("");
  const [milestoneDesc, setMilestoneDesc] = useState("");
  const [milestoneDue, setMilestoneDue] = useState("");

  const [approvalTitle, setApprovalTitle] = useState("");
  const [approvalDesc, setApprovalDesc] = useState("");

  // Edit project modal states
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editStatus, setEditStatus] = useState("active");
  const [editPriority, setEditPriority] = useState("medium");
  const [editDeadline, setEditDeadline] = useState("");

  // Edit task modal state
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [tTitle, setTTitle] = useState("");
  const [tDesc, setTDesc] = useState("");
  const [tStatus, setTStatus] = useState("todo");
  const [tPriority, setTPriority] = useState("medium");
  const [tDue, setTDue] = useState("");

  // Edit milestone modal state
  const [editingMilestone, setEditingMilestone] = useState<Milestone | null>(null);
  const [mTitle, setMTitle] = useState("");
  const [mDesc, setMDesc] = useState("");
  const [mStatus, setMStatus] = useState("pending");
  const [mDue, setMDue] = useState("");

  const { data: project, isLoading } = useQuery<ProjectDetail>({
    queryKey: ["project", id],
    queryFn: () => apiRequest<ProjectDetail>(`/api/projects/${id}`),
    enabled: Boolean(id),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["project", id] });
    queryClient.invalidateQueries({ queryKey: ["projects"] });
    queryClient.invalidateQueries({ queryKey: ["tasks"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
  };

  const updateProjectMut = useMutation({
    mutationFn: () =>
      apiRequest(`/api/projects/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: editName.trim(),
          description: editDesc.trim() || null,
          status: editStatus,
          priority: editPriority,
          deadline: editDeadline || null,
        }),
      }),
    onSuccess: () => {
      refresh();
      setEditOpen(false);
      toast("Project updated", "success");
    },
    onError: (err: any) => toast(err?.message || "Update failed", "error"),
  });

  const addTaskMut = useMutation({
    mutationFn: () =>
      apiRequest(`/api/projects/${id}/tasks`, {
        method: "POST",
        body: JSON.stringify({
          title: taskTitle.trim(),
          due_date: taskDue || null,
          priority: taskPriority,
        }),
      }),
    onSuccess: () => {
      refresh();
      setTaskTitle("");
      setTaskDue("");
      toast("Task added", "success");
    },
    onError: (err: any) => toast(err?.message || "Could not add task", "error"),
  });

  const updateTaskMut = useMutation({
    mutationFn: () =>
      apiRequest(`/api/tasks/${editingTask!.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          title: tTitle.trim(),
          description: tDesc.trim() || null,
          status: tStatus,
          priority: tPriority,
          due_date: tDue || null,
        }),
      }),
    onSuccess: () => {
      refresh();
      setEditingTask(null);
      toast("Task updated", "success");
    },
    onError: (err: any) => toast(err?.message || "Could not update task", "error"),
  });

  const toggleTaskMut = useMutation({
    mutationFn: (task: Task) =>
      apiRequest(`/api/tasks/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: task.status === "completed" ? "todo" : task.status === "todo" ? "in_progress" : "completed",
        }),
      }),
    onSuccess: refresh,
  });

  const deleteTaskMut = useMutation({
    mutationFn: (taskId: string) => apiRequest(`/api/tasks/${taskId}`, { method: "DELETE" }),
    onSuccess: () => {
      refresh();
      toast("Task deleted", "info");
    },
  });

  const addMilestoneMut = useMutation({
    mutationFn: () =>
      apiRequest(`/api/projects/${id}/milestones`, {
        method: "POST",
        body: JSON.stringify({
          title: milestoneTitle.trim(),
          description: milestoneDesc.trim() || null,
          due_date: milestoneDue || null,
        }),
      }),
    onSuccess: () => {
      refresh();
      setMilestoneTitle("");
      setMilestoneDesc("");
      setMilestoneDue("");
      toast("Milestone created", "success");
    },
  });

  const updateMilestoneMut = useMutation({
    mutationFn: () =>
      apiRequest(`/api/milestones/${editingMilestone!.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          title: mTitle.trim(),
          description: mDesc.trim() || null,
          status: mStatus,
          due_date: mDue || null,
        }),
      }),
    onSuccess: () => {
      refresh();
      setEditingMilestone(null);
      toast("Milestone updated", "success");
    },
  });

  const toggleMilestoneMut = useMutation({
    mutationFn: ({ mid, nextStatus }: { mid: string; nextStatus: string }) =>
      apiRequest(`/api/milestones/${mid}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      }),
    onSuccess: refresh,
  });

  const deleteMilestoneMut = useMutation({
    mutationFn: (mid: string) => apiRequest(`/api/milestones/${mid}`, { method: "DELETE" }),
    onSuccess: refresh,
  });

  const addApprovalMut = useMutation({
    mutationFn: () =>
      apiRequest(`/api/projects/${id}/approvals`, {
        method: "POST",
        body: JSON.stringify({
          title: approvalTitle.trim(),
          description: approvalDesc.trim() || null,
          status: "pending_review",
        }),
      }),
    onSuccess: () => {
      refresh();
      setApprovalTitle("");
      setApprovalDesc("");
      toast("Deliverable submitted for client approval", "success");
    },
  });

  const resubmitApprovalMut = useMutation({
    mutationFn: (aid: string) =>
      apiRequest(`/api/approvals/${aid}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "pending_review" }),
      }),
    onSuccess: () => {
      refresh();
      toast("Deliverable resubmitted for review", "success");
    },
  });

  const publishPortalMut = useMutation({
    mutationFn: (regenerate: boolean) =>
      apiRequest<Portal>(`/api/projects/${id}/portal/publish?regenerate=${regenerate}`, { method: "POST" }),
    onSuccess: (portal) => {
      refresh();
      navigator.clipboard?.writeText(portal.portal_url).catch(() => {});
      toast("Client portal published & link copied!", "success");
    },
    onError: (err: any) => toast(err?.message || "Failed to publish portal", "error"),
  });

  const revokePortalMut = useMutation({
    mutationFn: () => apiRequest(`/api/projects/${id}/portal`, { method: "DELETE" }),
    onSuccess: () => {
      refresh();
      toast("Client portal link revoked", "info");
    },
  });

  function openEditModal() {
    if (!project) return;
    setEditName(project.name);
    setEditDesc(project.description || "");
    setEditStatus(project.status);
    setEditPriority(project.priority);
    setEditDeadline(project.deadline || "");
    setEditOpen(true);
  }

  function openEditTask(t: Task) {
    setEditingTask(t);
    setTTitle(t.title);
    setTDesc(t.description || "");
    setTStatus(t.status);
    setTPriority(t.priority);
    setTDue(t.due_date || "");
  }

  function openEditMilestone(m: Milestone) {
    setEditingMilestone(m);
    setMTitle(m.title);
    setMDesc(m.description || "");
    setMStatus(m.status);
    setMDue(m.due_date || "");
  }

  if (isLoading || !project) {
    return (
      <AppLayout title="Project Details" breadcrumb="Workspace / Projects">
        <SkeletonCard className="h-64" />
      </AppLayout>
    );
  }

  return (
    <AppLayout
      title={project.name}
      breadcrumb={`Workspace / Projects / ${project.name}`}
      primaryAction={
        <div className="flex items-center gap-2">
          <button type="button" onClick={openEditModal} className="cf-btn-secondary h-9 py-0 px-3 text-xs sm:text-sm">
            Edit Project
          </button>
          <button
            type="button"
            onClick={() => publishPortalMut.mutate(false)}
            disabled={publishPortalMut.isPending}
            className="cf-btn-primary h-9 py-0 px-3.5 text-xs sm:text-sm"
          >
            <Globe className="h-4 w-4" />
            {project.portal ? "Portal Live" : "Publish Portal"}
          </button>
        </div>
      }
    >
      <div className="mb-4">
        <Link to="/projects" className="inline-flex items-center gap-1.5 text-xs font-medium text-[#737789] hover:text-[#171923] dark:hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to projects
        </Link>
      </div>

      {project.portal && (
        <div className="mb-6 rounded-[12px] border border-[#635BFF]/30 bg-gradient-to-r from-[#EEF0FF]/70 via-white to-[#EFF6FF]/60 dark:from-[#635BFF]/15 dark:via-[#131622] dark:to-[#131622] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Globe className="h-4 w-4 text-[#635BFF] shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#171923] dark:text-white">Public Client Portal Active</p>
              <p className="text-xs text-[#737789] truncate">{project.portal.portal_url}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(project.portal!.portal_url);
                toast("Portal URL copied", "success");
              }}
              className="cf-btn-secondary py-1.5 px-3 text-xs"
            >
              <Copy className="h-3.5 w-3.5" /> Copy
            </button>
            <a
              href={`/portal/${project.portal.token}`}
              target="_blank"
              rel="noreferrer"
              className="cf-btn-secondary py-1.5 px-3 text-xs"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Open
            </a>
            <button
              type="button"
              onClick={() => publishPortalMut.mutate(true)}
              className="cf-btn-secondary py-1.5 px-3 text-xs"
              title="Regenerate token"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => revokePortalMut.mutate()}
              className="cf-btn-secondary py-1.5 px-3 text-xs text-rose-600"
              title="Revoke portal link"
            >
              <ShieldOff className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[#E8EAF0] dark:border-slate-800 mb-6 overflow-x-auto">
        {(
          [
            ["overview", "Overview"],
            ["tasks", `Tasks (${project.tasks.length})`],
            ["milestones", `Milestones (${project.milestones.length})`],
            ["approvals", `Approvals (${project.approvals.length})`],
            ["activity", "Activity"],
          ] as [Tab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition whitespace-nowrap ${
              tab === key
                ? "border-[#635BFF] text-[#635BFF]"
                : "border-transparent text-[#737789] hover:text-[#171923] dark:hover:text-white"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* OVERVIEW TAB */}
      {tab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <div className="cf-card p-6 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={project.status} />
                <StatusBadge status={project.priority} />
                <span className="text-xs text-[#737789] ml-auto">Deadline: {formatDate(project.deadline)}</span>
              </div>
              <p className="text-sm text-[#737789] dark:text-slate-300 leading-relaxed">
                {project.description || "No project description provided."}
              </p>
              <div>
                <div className="flex justify-between text-xs text-[#737789] mb-1.5">
                  <span>Overall Progress</span>
                  <span className="font-semibold text-[#171923] dark:text-white">{project.progress}%</span>
                </div>
                <div className="h-2 rounded-full bg-[#EEF0FF] dark:bg-slate-800 overflow-hidden">
                  <div className="h-full rounded-full bg-[#635BFF]" style={{ width: `${project.progress}%` }} />
                </div>
              </div>
            </div>

            <div className="cf-card p-6">
              <h3 className="text-sm font-semibold mb-4">Recent Project Activity</h3>
              {!project.activities.length ? (
                <p className="text-sm text-[#737789]">No activity recorded yet.</p>
              ) : (
                <div className="space-y-3">
                  {project.activities.slice(0, 6).map((a) => (
                    <div key={a.id} className="flex items-start justify-between gap-3 text-sm">
                      <div>
                        <span className="font-medium">{a.actor}</span>{" "}
                        <span className="text-[#737789]">{a.description}</span>
                      </div>
                      <span className="text-xs text-[#737789] whitespace-nowrap">{formatRelativeTime(a.created_at)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-6">
            <div className="cf-card p-5 space-y-3">
              <h3 className="text-sm font-semibold">Client Details</h3>
              <div className="text-sm space-y-1.5">
                <p className="font-medium">{project.client_name || "No client assigned"}</p>
                {project.client_company && <p className="text-xs text-[#737789]">{project.client_company}</p>}
                {project.client_email && <p className="text-xs text-[#635BFF]">{project.client_email}</p>}
              </div>
            </div>

            <div className="cf-card p-5 space-y-2 text-sm">
              <h3 className="text-sm font-semibold mb-2">Timeline</h3>
              <div className="flex justify-between">
                <span className="text-[#737789]">Start date</span>
                <span>{formatDate(project.start_date)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#737789]">Deadline</span>
                <span>{formatDate(project.deadline)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#737789]">Tasks done</span>
                <span>
                  {project.completed_task_count} / {project.task_count}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#737789]">Milestones</span>
                <span>
                  {project.completed_milestone_count} / {project.milestone_count}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TASKS TAB */}
      {tab === "tasks" && (
        <div className="space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (taskTitle.trim()) addTaskMut.mutate();
            }}
            className="cf-card p-4 flex flex-col sm:flex-row gap-3"
          >
            <Input
              type="text"
              required
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="Add a new task..."
              wrapperClassName="flex-1"
            />
            <Input type="date" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} wrapperClassName="sm:w-40" />
            <Select value={taskPriority} onChange={(e) => setTaskPriority(e.target.value)} className="sm:w-32">
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </Select>
            <button type="submit" disabled={addTaskMut.isPending} className="cf-btn-primary h-11 shrink-0">
              <Plus className="h-4 w-4" /> Add Task
            </button>
          </form>

          <div className="cf-card divide-y divide-[#E8EAF0] dark:divide-slate-800">
            {!project.tasks.length ? (
              <p className="p-8 text-center text-sm text-[#737789]">No tasks yet. Add one above or via Claude MCP.</p>
            ) : (
              project.tasks.map((t) => (
                <div key={t.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => toggleTaskMut.mutate(t)}
                      className="text-[#635BFF] shrink-0"
                      title="Cycle status (To Do → In Progress → Completed)"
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
                      <p className="text-xs text-[#737789]">Due {formatDate(t.due_date)}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusBadge status={t.priority} />
                    <StatusBadge status={t.status} />
                    <button
                      type="button"
                      onClick={() => openEditTask(t)}
                      className="p-1.5 text-[#737789] hover:text-[#635BFF]"
                      title="Edit task"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteTaskMut.mutate(t.id)}
                      className="p-1.5 text-[#737789] hover:text-rose-600"
                      title="Delete task"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* MILESTONES TAB */}
      {tab === "milestones" && (
        <div className="space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (milestoneTitle.trim()) addMilestoneMut.mutate();
            }}
            className="cf-card p-4 grid grid-cols-1 sm:grid-cols-12 gap-3"
          >
            <Input
              type="text"
              required
              value={milestoneTitle}
              onChange={(e) => setMilestoneTitle(e.target.value)}
              placeholder="Milestone title..."
              wrapperClassName="sm:col-span-4"
            />
            <Input
              type="text"
              value={milestoneDesc}
              onChange={(e) => setMilestoneDesc(e.target.value)}
              placeholder="Description (optional)"
              wrapperClassName="sm:col-span-4"
            />
            <Input
              type="date"
              value={milestoneDue}
              onChange={(e) => setMilestoneDue(e.target.value)}
              wrapperClassName="sm:col-span-2"
            />
            <button type="submit" disabled={addMilestoneMut.isPending} className="cf-btn-primary h-11 sm:col-span-2">
              <Plus className="h-4 w-4" /> Add
            </button>
          </form>

          <div className="cf-card divide-y divide-[#E8EAF0] dark:divide-slate-800">
            {!project.milestones.length ? (
              <p className="p-8 text-center text-sm text-[#737789]">No milestones yet.</p>
            ) : (
              project.milestones.map((m) => (
                <div key={m.id} className="px-5 py-4 flex items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        toggleMilestoneMut.mutate({
                          mid: m.id,
                          nextStatus: m.status === "completed" ? "pending" : "completed",
                        })
                      }
                      className="mt-0.5"
                    >
                      {m.status === "completed" ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                      ) : (
                        <Circle className="h-5 w-5 text-[#737789]" />
                      )}
                    </button>
                    <div>
                      <p className="text-sm font-semibold">{m.title}</p>
                      {m.description && <p className="text-xs text-[#737789] mt-0.5">{m.description}</p>}
                      <p className="text-xs text-[#737789] mt-1">Target: {formatDate(m.due_date)}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={m.status} />
                    <button
                      type="button"
                      onClick={() => openEditMilestone(m)}
                      className="p-1.5 text-[#737789] hover:text-[#635BFF]"
                      title="Edit milestone"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteMilestoneMut.mutate(m.id)}
                      className="p-1.5 text-[#737789] hover:text-rose-600"
                      title="Delete milestone"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* APPROVALS TAB */}
      {tab === "approvals" && (
        <div className="space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (approvalTitle.trim()) addApprovalMut.mutate();
            }}
            className="cf-card p-4 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                type="text"
                required
                value={approvalTitle}
                onChange={(e) => setApprovalTitle(e.target.value)}
                placeholder="Deliverable title (e.g., Homepage Mockup v2)"
                wrapperClassName="sm:col-span-2"
              />
              <button type="submit" disabled={addApprovalMut.isPending} className="cf-btn-primary h-11">
                <Plus className="h-4 w-4" /> Submit for Review
              </button>
            </div>
            <Textarea
              rows={2}
              value={approvalDesc}
              onChange={(e) => setApprovalDesc(e.target.value)}
              placeholder="Deliverable notes or review links..."
            />
          </form>

          <div className="space-y-3">
            {!project.approvals.length ? (
              <div className="cf-card p-8 text-center text-sm text-[#737789]">No approval requests yet.</div>
            ) : (
              project.approvals.map((a) => (
                <div key={a.id} className="cf-card p-5 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-semibold">{a.title}</h4>
                      {a.description && <p className="text-sm text-[#737789] mt-1">{a.description}</p>}
                    </div>
                    <StatusBadge status={a.status} />
                  </div>
                  {a.feedback && (
                    <div className="rounded-[10px] bg-[#F8F9FC] dark:bg-[#0F121D] border border-[#E8EAF0] dark:border-slate-800 p-3 text-xs">
                      <span className="font-semibold text-[#171923] dark:text-white">Client feedback: </span>
                      <span className="text-[#737789]">{a.feedback}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-xs text-[#737789] pt-1">
                    <span>Submitted {formatDate(a.submitted_at)}</span>
                    {a.status === "changes_requested" && (
                      <button
                        type="button"
                        onClick={() => resubmitApprovalMut.mutate(a.id)}
                        className="text-[#635BFF] font-medium hover:underline"
                      >
                        Resubmit for review
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ACTIVITY TAB */}
      {tab === "activity" && (
        <div className="cf-card divide-y divide-[#E8EAF0] dark:divide-slate-800">
          {!project.activities.length ? (
            <p className="p-8 text-center text-sm text-[#737789]">No activity yet.</p>
          ) : (
            project.activities.map((a) => (
              <div key={a.id} className="px-5 py-3.5 flex items-center justify-between gap-4 text-sm">
                <div>
                  <span className="font-semibold">{a.actor}</span>{" "}
                  <span className="rounded bg-[#F8F9FC] dark:bg-slate-800 border border-[#E8EAF0] dark:border-slate-700 px-1.5 py-0.5 text-[10px] uppercase text-[#737789] mx-1">
                    {a.actor_type}
                  </span>
                  <span className="text-[#737789]">{a.description}</span>
                </div>
                <span className="text-xs text-[#737789] whitespace-nowrap">{formatRelativeTime(a.created_at)}</span>
              </div>
            ))
          )}
        </div>
      )}

      {/* Edit Project Modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit Project">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateProjectMut.mutate();
          }}
          className="space-y-4"
        >
          <FormField label="Name">
            <Input type="text" required value={editName} onChange={(e) => setEditName(e.target.value)} />
          </FormField>
          <FormField label="Description">
            <Textarea rows={3} value={editDesc} onChange={(e) => setEditDesc(e.target.value)} />
          </FormField>
          <div className="grid grid-cols-3 gap-3">
            <FormField label="Status">
              <Select value={editStatus} onChange={(e) => setEditStatus(e.target.value)}>
                <option value="planning">Planning</option>
                <option value="active">Active</option>
                <option value="on_hold">On Hold</option>
                <option value="completed">Completed</option>
                <option value="archived">Archived</option>
              </Select>
            </FormField>
            <FormField label="Priority">
              <Select value={editPriority} onChange={(e) => setEditPriority(e.target.value)}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </FormField>
            <FormField label="Deadline">
              <Input type="date" value={editDeadline} onChange={(e) => setEditDeadline(e.target.value)} />
            </FormField>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditOpen(false)} className="cf-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={updateProjectMut.isPending} className="cf-btn-primary">
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Task Modal */}
      <Modal open={Boolean(editingTask)} onClose={() => setEditingTask(null)} title="Edit Task">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateTaskMut.mutate();
          }}
          className="space-y-4"
        >
          <FormField label="Title">
            <Input type="text" required value={tTitle} onChange={(e) => setTTitle(e.target.value)} />
          </FormField>
          <FormField label="Description">
            <Textarea rows={2} value={tDesc} onChange={(e) => setTDesc(e.target.value)} />
          </FormField>
          <div className="grid grid-cols-3 gap-3">
            <FormField label="Status">
              <Select value={tStatus} onChange={(e) => setTStatus(e.target.value)}>
                <option value="todo">To Do</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
              </Select>
            </FormField>
            <FormField label="Priority">
              <Select value={tPriority} onChange={(e) => setTPriority(e.target.value)}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </FormField>
            <FormField label="Due Date">
              <Input type="date" value={tDue} onChange={(e) => setTDue(e.target.value)} />
            </FormField>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditingTask(null)} className="cf-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={updateTaskMut.isPending} className="cf-btn-primary">
              Save Task
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Milestone Modal */}
      <Modal open={Boolean(editingMilestone)} onClose={() => setEditingMilestone(null)} title="Edit Milestone">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateMilestoneMut.mutate();
          }}
          className="space-y-4"
        >
          <FormField label="Title">
            <Input type="text" required value={mTitle} onChange={(e) => setMTitle(e.target.value)} />
          </FormField>
          <FormField label="Description">
            <Textarea rows={2} value={mDesc} onChange={(e) => setMDesc(e.target.value)} />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Status">
              <Select value={mStatus} onChange={(e) => setMStatus(e.target.value)}>
                <option value="pending">Pending</option>
                <option value="completed">Completed</option>
              </Select>
            </FormField>
            <FormField label="Due Date">
              <Input type="date" value={mDue} onChange={(e) => setMDue(e.target.value)} />
            </FormField>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditingMilestone(null)} className="cf-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={updateMilestoneMut.isPending} className="cf-btn-primary">
              Save Milestone
            </button>
          </div>
        </form>
      </Modal>
    </AppLayout>
  );
}
