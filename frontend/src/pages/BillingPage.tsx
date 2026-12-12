import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CreditCard, FileText, PauseCircle, PlayCircle, ShieldCheck } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { StatusBadge } from "@/components/common/Badge";
import { SubscriptionTierGrid } from "@/components/pricing/SubscriptionTierGrid";
import { FormField, Input, Select } from "@/components/ui/FormPrimitives";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { apiRequest } from "@/services/api";
import { formatDate, formatMinorCurrency } from "@/lib/utils";
import type { Invoice, PaymentTransaction, Plan, SubscriptionState } from "@/types";

declare global {
  interface Window {
    Razorpay?: any;
  }
}

export function BillingPage() {
  const { user, workspace } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);

  // Billing details form
  const [bName, setBName] = useState(user?.full_name || "");
  const [bEmail, setBEmail] = useState(user?.email || "");
  const [bCountry, setBCountry] = useState(workspace?.billing_country || "IN");
  const [bAddress, setBAddress] = useState("");
  const [bPostal, setBPostal] = useState("");
  const [bGstin, setBGstin] = useState("");

  const { data: plans = [] } = useQuery<Plan[]>({
    queryKey: ["billing-plans"],
    queryFn: () => apiRequest<Plan[]>("/api/billing/plans"),
  });

  const { data: sub, isLoading } = useQuery<SubscriptionState>({
    queryKey: ["billing-subscription"],
    queryFn: () => apiRequest<SubscriptionState>("/api/billing/subscription"),
  });

  const { data: history = [] } = useQuery<PaymentTransaction[]>({
    queryKey: ["billing-history"],
    queryFn: () => apiRequest<PaymentTransaction[]>("/api/billing/history"),
  });

  const { data: invoices = [] } = useQuery<Invoice[]>({
    queryKey: ["billing-invoices"],
    queryFn: () => apiRequest<Invoice[]>("/api/billing/invoices"),
  });

  useEffect(() => {
    if (sub?.billing_details) {
      setBName(sub.billing_details.name);
      setBEmail(sub.billing_details.email);
      setBCountry(sub.billing_details.country);
      setBAddress(sub.billing_details.address || "");
      setBPostal(sub.billing_details.postal_code || "");
      setBGstin(sub.billing_details.gstin || "");
    }
  }, [sub]);

  const invalidateBilling = () => {
    queryClient.invalidateQueries({ queryKey: ["billing-subscription"] });
    queryClient.invalidateQueries({ queryKey: ["billing-history"] });
    queryClient.invalidateQueries({ queryKey: ["billing-invoices"] });
  };

  const saveDetailsMut = useMutation({
    mutationFn: () =>
      apiRequest("/api/billing/details", {
        method: "PUT",
        body: JSON.stringify({
          name: bName.trim(),
          email: bEmail.trim(),
          country: bCountry.toUpperCase(),
          address: bAddress.trim() || null,
          postal_code: bPostal.trim() || null,
          gstin: bGstin.trim() || null,
        }),
      }),
    onSuccess: () => {
      invalidateBilling();
      toast("Billing details saved", "success");
    },
    onError: (err: any) => toast(err?.message || "Failed to save billing details", "error"),
  });

  const cancelMut = useMutation({
    mutationFn: () =>
      apiRequest<SubscriptionState>("/api/billing/cancel", {
        method: "POST",
        body: JSON.stringify({ cancel_at_cycle_end: true }),
      }),
    onSuccess: () => {
      invalidateBilling();
      toast("Subscription scheduled to cancel at period end. Your data remains safe.", "info");
    },
    onError: (err: any) => toast(err?.message || "Failed to cancel subscription", "error"),
  });

  const pauseMut = useMutation({
    mutationFn: () => apiRequest<SubscriptionState>("/api/billing/pause", { method: "POST" }),
    onSuccess: () => {
      invalidateBilling();
      toast("Subscription paused", "info");
    },
    onError: (err: any) => toast(err?.message || "Failed to pause subscription", "error"),
  });

  const resumeMut = useMutation({
    mutationFn: () => apiRequest<SubscriptionState>("/api/billing/resume", { method: "POST" }),
    onSuccess: () => {
      invalidateBilling();
      toast("Subscription resumed", "success");
    },
    onError: (err: any) => toast(err?.message || "Failed to resume subscription", "error"),
  });

  async function handleSelectPlan(plan: Plan, interval: "monthly" | "annual", currency: "INR" | "USD") {
    if (plan.code === "starter") {
      toast("You are already eligible for the Starter plan. Cancel any active paid plan below to downgrade.", "info");
      return;
    }
    setLoadingPlan(plan.code);
    try {
      const checkout = await apiRequest<any>("/api/billing/checkout/subscription", {
        method: "POST",
        body: JSON.stringify({
          plan_code: plan.code,
          interval,
          currency,
        }),
      });

      if (!window.Razorpay) {
        throw new Error("Razorpay Checkout script failed to load. Please refresh and try again.");
      }

      const rzp = new window.Razorpay({
        key: checkout.razorpay_key_id,
        subscription_id: checkout.subscription_id,
        name: "ClientFlow",
        description: `${checkout.plan_name} (${checkout.interval}) — ${checkout.display_amount}`,
        prefill: checkout.prefill,
        notes: checkout.notes,
        theme: { color: "#635BFF" },
        modal: {
          ondismiss: () => {
            toast("Checkout cancelled. No charges were made.", "info");
          },
        },
        handler: async (response: any) => {
          try {
            await apiRequest("/api/billing/verify-subscription", {
              method: "POST",
              body: JSON.stringify({
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_subscription_id: response.razorpay_subscription_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });
            invalidateBilling();
            toast("Subscription verified and activated!", "success");
          } catch (verifyErr: any) {
            toast(verifyErr?.message || "Payment signature verification failed.", "error");
          }
        },
      });
      rzp.on("payment.failed", (resp: any) => {
        toast(resp?.error?.description || "Payment failed. Please retry.", "error");
      });
      rzp.open();
    } catch (err: any) {
      toast(err?.message || "Unable to initiate Razorpay checkout", "error");
    } finally {
      setLoadingPlan(null);
    }
  }

  const defaultCurrency: "INR" | "USD" = (sub?.currency || "INR").toUpperCase() === "USD" ? "USD" : "INR";

  return (
    <AppLayout
      title="Billing & Subscriptions"
      subtitle="Manage your plan, regional billing details, payment history, and invoices."
      breadcrumb="Manage / Billing"
    >
      {/* Current Subscription Summary */}
      <div className="cf-card p-6 mb-8">
        {isLoading || !sub ? (
          <p className="text-sm text-[#737789]">Loading subscription...</p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-5 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold">{sub.plan_name} Plan</h2>
                <StatusBadge status={sub.status} />
                <span className="rounded bg-[#F8F9FC] dark:bg-slate-800 border border-[#E8EAF0] dark:border-slate-700 px-2 py-0.5 text-[11px] uppercase text-[#737789]">
                  Razorpay {sub.razorpay_environment}
                </span>
              </div>
              <p className="text-2xl font-bold">
                {sub.display_amount}{" "}
                <span className="text-sm font-normal text-[#737789]">
                  {sub.amount_minor === 0 ? "Free forever" : `/ ${sub.interval} (${sub.currency})`}
                </span>
              </p>
              {sub.current_period_end && (
                <p className="text-xs text-[#737789]">
                  {sub.cancel_at_period_end ? "Access ends on" : "Next renewal"}: {formatDate(sub.current_period_end)}
                </p>
              )}

              {sub.plan_code !== "starter" && (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {sub.status === "active" && !sub.cancel_at_period_end && (
                    <>
                      <button
                        type="button"
                        onClick={() => pauseMut.mutate()}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#737789] hover:text-[#171923]"
                      >
                        <PauseCircle className="h-3.5 w-3.5" /> Pause
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm("Cancel subscription at the end of the current billing period?")) {
                            cancelMut.mutate();
                          }
                        }}
                        className="text-xs font-medium text-rose-600 hover:underline"
                      >
                        Cancel at period end
                      </button>
                    </>
                  )}
                  {sub.status === "paused" && (
                    <button
                      type="button"
                      onClick={() => resumeMut.mutate()}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#635BFF] hover:underline"
                    >
                      <PlayCircle className="h-3.5 w-3.5" /> Resume subscription
                    </button>
                  )}
                  {sub.status === "past_due" && (
                    <button
                      type="button"
                      onClick={() => {
                        const p = plans.find((x) => x.code === sub.plan_code);
                        if (p) handleSelectPlan(p, (sub.interval as any) || "monthly", defaultCurrency);
                      }}
                      className="cf-btn-primary py-1.5 px-3 text-xs"
                    >
                      Retry Payment
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="lg:col-span-7 grid grid-cols-3 gap-4">
              {[
                {
                  label: "Active Projects",
                  used: sub.usage.active_projects,
                  max: sub.limits.max_active_projects,
                },
                {
                  label: "Clients",
                  used: sub.usage.clients,
                  max: sub.limits.max_clients ?? "Unlimited",
                },
                {
                  label: "Seats",
                  used: sub.usage.members,
                  max: sub.limits.max_members,
                },
              ].map((m) => (
                <div
                  key={m.label}
                  className="rounded-[10px] border border-[#E8EAF0] dark:border-slate-800 bg-[#F8F9FC] dark:bg-[#0F121D] p-3.5"
                >
                  <p className="text-xs text-[#737789]">{m.label}</p>
                  <p className="mt-1 text-lg font-semibold">
                    {m.used} <span className="text-xs font-normal text-[#737789]">/ {m.max}</span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {sub && !sub.razorpay_configured && (
          <div className="mt-5 rounded-[10px] border border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Razorpay Test Mode keys (<code>RAZORPAY_KEY_ID</code>, <code>RAZORPAY_KEY_SECRET</code>,{" "}
              <code>RAZORPAY_WEBHOOK_SECRET</code>) are not configured in this environment yet. Paid checkout will
              activate once credentials are set.
            </span>
          </div>
        )}
      </div>

      {/* Pricing Cards */}
      <div className="mb-10">
        <h2 className="text-lg font-semibold mb-5">Available Plans</h2>
        {plans.length > 0 && (
          <SubscriptionTierGrid
            plans={plans}
            defaultCurrency={defaultCurrency}
            currentPlanCode={sub?.plan_code}
            loadingPlanCode={loadingPlan}
            onSelectPlan={handleSelectPlan}
          />
        )}
      </div>

      {/* Billing Details & Invoices */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveDetailsMut.mutate();
          }}
          className="lg:col-span-5 cf-card p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-[#635BFF]" />
            <h3 className="text-base font-semibold">Billing &amp; Tax Details</h3>
          </div>
          <div className="space-y-3">
            <FormField label="Billing Name">
              <Input
                type="text"
                required
                value={bName}
                onChange={(e) => setBName(e.target.value)}
                placeholder="Billing contact or company name"
              />
            </FormField>
            <FormField label="Billing Email">
              <Input
                type="email"
                required
                value={bEmail}
                onChange={(e) => setBEmail(e.target.value)}
                placeholder="billing@studio.com"
              />
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Country">
                <Select value={bCountry} onChange={(e) => setBCountry(e.target.value)}>
                  <option value="IN">India (IN)</option>
                  <option value="US">United States (US)</option>
                  <option value="GB">United Kingdom (GB)</option>
                  <option value="SG">Singapore (SG)</option>
                  <option value="CA">Canada (CA)</option>
                </Select>
              </FormField>
              <FormField label="Postal / PIN Code">
                <Input
                  type="text"
                  value={bPostal}
                  onChange={(e) => setBPostal(e.target.value)}
                  placeholder="560001"
                />
              </FormField>
            </div>
            <FormField label="Street Address">
              <Input
                type="text"
                value={bAddress}
                onChange={(e) => setBAddress(e.target.value)}
                placeholder="Street address"
              />
            </FormField>
            <FormField label="GSTIN (Optional)">
              <Input
                type="text"
                value={bGstin}
                onChange={(e) => setBGstin(e.target.value)}
                placeholder="22AAAAA0000A1Z5"
              />
            </FormField>
          </div>
          <button type="submit" disabled={saveDetailsMut.isPending} className="cf-btn-primary h-11 w-full">
            {saveDetailsMut.isPending ? "Saving..." : "Save Billing Details"}
          </button>
          <p className="text-[11px] text-[#737789]">
            International USD payments via Razorpay settle in INR after conversion; original currency and settlement
            records are stored separately.
          </p>
        </form>

        <div className="lg:col-span-7 space-y-6">
          <div className="cf-card overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E8EAF0] dark:border-slate-800 flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#635BFF]" />
              <h3 className="text-sm font-semibold">Invoices</h3>
            </div>
            {!invoices.length ? (
              <p className="p-6 text-center text-sm text-[#737789]">No invoices generated yet.</p>
            ) : (
              <div className="divide-y divide-[#E8EAF0] dark:divide-slate-800">
                {invoices.map((inv) => (
                  <div key={inv.id} className="px-5 py-3.5 flex items-center justify-between text-sm">
                    <div>
                      <p className="font-medium">{inv.invoice_number}</p>
                      <p className="text-xs text-[#737789]">
                        {inv.plan_code.toUpperCase()} ({inv.interval}) · {formatDate(inv.issued_at)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-semibold">{formatMinorCurrency(inv.total_minor, inv.currency)}</span>
                      <StatusBadge status={inv.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="cf-card overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E8EAF0] dark:border-slate-800 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#635BFF]" />
              <h3 className="text-sm font-semibold">Payment History</h3>
            </div>
            {!history.length ? (
              <p className="p-6 text-center text-sm text-[#737789]">No payment transactions yet.</p>
            ) : (
              <div className="divide-y divide-[#E8EAF0] dark:divide-slate-800">
                {history.map((tx) => (
                  <div key={tx.id} className="px-5 py-3.5 flex items-center justify-between text-sm">
                    <div>
                      <p className="font-medium">{tx.provider_payment_id || tx.id}</p>
                      <p className="text-xs text-[#737789]">
                        {formatDate(tx.created_at)} {tx.method ? `· ${tx.method}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-semibold">{formatMinorCurrency(tx.amount_minor, tx.currency)}</span>
                      <StatusBadge status={tx.status} />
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
