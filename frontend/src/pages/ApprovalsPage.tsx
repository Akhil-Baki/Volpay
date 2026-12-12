import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { StatusBadge } from "@/components/common/Badge";
import { EmptyState } from "@/components/common/EmptyState";
import { Select } from "@/components/ui/FormPrimitives";
import { useToast } from "@/contexts/ToastContext";
import { apiRequest } from "@/services/api";
import { formatDate } from "@/lib/utils";
import type { Approval } from "@/types";

export function ApprovalsPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [statusFilter, setStatusFilter] = useState("");

  const { data: approvals = [], isLoading } = useQuery<Approval[]>({
    queryKey: ["approvals", statusFilter],
    queryFn: () =>
      apiRequest<Approval[]>(`/api/approvals${statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : ""}`),
  });

  const resubmitMut = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/api/approvals/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "pending_review" }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["approvals"] });
      toast("Resubmitted for client review", "success");
    },
  });

  return (
    <AppLayout
      title="Approvals"
      subtitle="Review deliverable sign-offs and client revision requests."
      breadcrumb="Workspace / Approvals"
    >
      <div className="mb-6">
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-52 h-10">
          <option value="">All statuses</option>
          <option value="pending_review">Pending Review</option>
          <option value="approved">Approved</option>
          <option value="changes_requested">Changes Requested</option>
          <option value="draft">Draft</option>
        </Select>
      </div>

      {isLoading ? (
        <div className="cf-card p-8 text-center text-sm text-[#737789]">Loading approvals...</div>
      ) : !approvals.length ? (
        <EmptyState
          icon={<ShieldCheck className="h-5 w-5" />}
          title="No approval requests"
          description="Submit a deliverable from any project or ask Claude to create an approval request."
        />
      ) : (
        <div className="space-y-4">
          {approvals.map((a) => (
            <div key={a.id} className="cf-card p-5 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold">{a.title}</h3>
                  <p className="text-xs text-[#737789] mt-0.5">
                    <Link to={`/projects/${a.project_id}`} className="text-[#635BFF] hover:underline font-medium">
                      {a.project_name}
                    </Link>{" "}
                    · {a.client_name || "No client"} · Submitted {formatDate(a.submitted_at)}
                  </p>
                </div>
                <StatusBadge status={a.status} />
              </div>
              {a.description && <p className="text-sm text-[#737789]">{a.description}</p>}
              {a.feedback && (
                <div className="rounded-[10px] bg-[#F8F9FC] dark:bg-[#0F121D] border border-[#E8EAF0] dark:border-slate-800 p-3 text-xs">
                  <span className="font-semibold">Client feedback: </span>
                  <span className="text-[#737789]">{a.feedback}</span>
                </div>
              )}
              {a.status === "changes_requested" && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => resubmitMut.mutate(a.id)}
                    className="cf-btn-secondary py-1.5 text-xs"
                  >
                    Resubmit for review
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </AppLayout>
  );
}
