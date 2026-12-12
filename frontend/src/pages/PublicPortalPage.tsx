import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import { Calendar, CheckCircle2, Clock, MessageSquare, ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/common/BrandLogo";
import { StatusBadge } from "@/components/common/Badge";
import { Textarea } from "@/components/ui/FormPrimitives";
import { useToast } from "@/contexts/ToastContext";
import { apiRequest } from "@/services/api";
import { formatDate, formatRelativeTime } from "@/lib/utils";
import type { PublicPortal } from "@/types";

export function PublicPortalPage() {
  const { token } = useParams<{ token: string }>();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [feedbackMap, setFeedbackMap] = useState<Record<string, string>>({});

  const { data, isLoading, error } = useQuery<PublicPortal>({
    queryKey: ["public-portal", token],
    queryFn: () => apiRequest<PublicPortal>(`/api/portal/${token}`),
    enabled: Boolean(token),
    retry: false,
  });

  const reviewMut = useMutation({
    mutationFn: ({ approvalId, decision }: { approvalId: string; decision: "approved" | "changes_requested" }) =>
      apiRequest(`/api/portal/${token}/approvals/${approvalId}/review`, {
        method: "POST",
        body: JSON.stringify({
          decision,
          feedback: feedbackMap[approvalId]?.trim() || null,
        }),
      }),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ["public-portal", token] });
      toast(
        vars.decision === "approved" ? "Deliverable approved! Thank you." : "Revision request sent.",
        "success"
      );
    },
    onError: (err: any) => toast(err?.message || "Could not submit review", "error"),
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F8F9FC] dark:bg-[#0B0D14] flex items-center justify-center p-6">
        <p className="text-sm text-[#737789]">Loading client portal...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#F8F9FC] dark:bg-[#0B0D14] flex flex-col items-center justify-center p-6 text-center">
        <BrandLogo className="mb-6" />
        <div className="cf-card max-w-md p-8">
          <h1 className="text-lg font-semibold">Portal link unavailable</h1>
          <p className="mt-2 text-sm text-[#737789]">
            This client portal link is invalid or has been revoked by the project owner.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F9FC] dark:bg-[#0B0D14] text-[#171923] dark:text-slate-100">
      <header className="border-b border-[#E8EAF0] dark:border-slate-800 bg-white dark:bg-[#10131E]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-[#737789]">Client Portal by</p>
            <p className="text-sm font-semibold">{data.agency_name}</p>
          </div>
          <BrandLogo />
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="cf-card bg-gradient-to-br from-[#EEF0FF]/60 via-white to-white dark:from-[#635BFF]/10 dark:via-[#131622] dark:to-[#131622] p-6 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              {data.client_name && (
                <p className="text-xs font-semibold uppercase tracking-wider text-[#635BFF] mb-1">
                  Prepared for {data.client_name}
                </p>
              )}
              <h1 className="text-2xl font-bold tracking-tight">{data.project_name}</h1>
              {data.description && (
                <p className="mt-2 text-sm text-[#737789] dark:text-slate-400 leading-relaxed">{data.description}</p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={data.status} />
              {data.deadline && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E8EAF0] dark:border-slate-700 bg-white dark:bg-[#0F121D] px-3 py-1 text-xs text-[#737789]">
                  <Calendar className="h-3.5 w-3.5" /> Due {formatDate(data.deadline)}
                </span>
              )}
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs font-medium text-[#737789] mb-1.5">
              <span>Project Progress</span>
              <span className="text-[#171923] dark:text-white">{data.progress}%</span>
            </div>
            <div className="h-2.5 rounded-full bg-[#EEF0FF] dark:bg-slate-800 overflow-hidden">
              <div className="h-full rounded-full bg-[#635BFF] transition-all" style={{ width: `${data.progress}%` }} />
            </div>
          </div>
        </div>

        {/* Deliverables & Approvals */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#635BFF]" />
            <h2 className="text-lg font-semibold">Deliverables &amp; Approvals</h2>
          </div>

          {!data.approvals.length ? (
            <div className="cf-card p-6 text-sm text-[#737789]">No deliverables submitted for review yet.</div>
          ) : (
            <div className="space-y-4">
              {data.approvals.map((app) => (
                <div key={app.id} className="cf-card p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold">{app.title}</h3>
                      {app.description && <p className="mt-1 text-sm text-[#737789]">{app.description}</p>}
                    </div>
                    <StatusBadge status={app.status} />
                  </div>

                  {app.feedback && (
                    <div className="rounded-[10px] bg-[#F8F9FC] dark:bg-[#0F121D] border border-[#E8EAF0] dark:border-slate-800 p-3 text-xs">
                      <span className="font-semibold">Recorded feedback: </span>
                      <span className="text-[#737789]">{app.feedback}</span>
                    </div>
                  )}

                  {app.status === "pending_review" && (
                    <div className="pt-3 border-t border-[#E8EAF0] dark:border-slate-800 space-y-3">
                      <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#737789]">
                        <MessageSquare className="h-3.5 w-3.5" /> Feedback or revision notes (optional)
                      </label>
                      <Textarea
                        rows={2}
                        value={feedbackMap[app.id] || ""}
                        onChange={(e) => setFeedbackMap((prev) => ({ ...prev, [app.id]: e.target.value }))}
                        placeholder="Share your approval note or requested changes..."
                      />
                      <div className="flex flex-wrap gap-2.5">
                        <button
                          type="button"
                          disabled={reviewMut.isPending}
                          onClick={() => reviewMut.mutate({ approvalId: app.id, decision: "approved" })}
                          className="cf-btn-primary"
                        >
                          <CheckCircle2 className="h-4 w-4" /> Approve Deliverable
                        </button>
                        <button
                          type="button"
                          disabled={reviewMut.isPending}
                          onClick={() => reviewMut.mutate({ approvalId: app.id, decision: "changes_requested" })}
                          className="cf-btn-secondary text-rose-600 dark:text-rose-400"
                        >
                          Request Changes
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Milestones & Completed Tasks */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="cf-card p-6">
            <h2 className="text-base font-semibold mb-4">Milestones</h2>
            {!data.upcoming_milestones.length ? (
              <p className="text-sm text-[#737789]">No milestones published yet.</p>
            ) : (
              <div className="space-y-3">
                {data.upcoming_milestones.map((m, idx) => (
                  <div key={idx} className="flex items-start justify-between gap-3 text-sm">
                    <div>
                      <p className="font-medium">{m.title}</p>
                      <p className="text-xs text-[#737789]">Target: {formatDate(m.due_date)}</p>
                    </div>
                    <StatusBadge status={m.status} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="cf-card p-6">
            <h2 className="text-base font-semibold mb-4">Completed Tasks</h2>
            {!data.completed_tasks.length ? (
              <p className="text-sm text-[#737789]">No completed tasks yet.</p>
            ) : (
              <ul className="space-y-2.5">
                {data.completed_tasks.map((t, idx) => (
                  <li key={idx} className="flex items-center gap-2.5 text-sm">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>{t.title}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Updates */}
        {data.updates.length > 0 && (
          <div className="cf-card p-6">
            <h2 className="text-base font-semibold mb-4">Project Updates</h2>
            <div className="space-y-3">
              {data.updates.map((u, idx) => (
                <div key={idx} className="flex items-center justify-between gap-4 text-sm">
                  <span className="text-[#737789]">{u.description}</span>
                  <span className="text-xs text-[#737789] inline-flex items-center gap-1 whitespace-nowrap">
                    <Clock className="h-3 w-3" /> {formatRelativeTime(u.created_at)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
