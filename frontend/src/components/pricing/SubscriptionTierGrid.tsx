import { useState } from "react";
import { motion } from "framer-motion";
import { Check, Sparkles, ArrowUpRight } from "lucide-react";
import type { Plan } from "@/types";
import { cn } from "@/lib/utils";

interface SubscriptionTierGridProps {
  plans: Plan[];
  defaultCurrency?: "INR" | "USD";
  defaultInterval?: "monthly" | "annual";
  currentPlanCode?: string;
  loadingPlanCode?: string | null;
  onSelectPlan: (plan: Plan, interval: "monthly" | "annual", currency: "INR" | "USD") => void;
}

export function SubscriptionTierGrid({
  plans,
  defaultCurrency = "INR",
  defaultInterval = "monthly",
  currentPlanCode,
  loadingPlanCode,
  onSelectPlan,
}: SubscriptionTierGridProps) {
  const [interval, setInterval] = useState<"monthly" | "annual">(defaultInterval);
  const [currency, setCurrency] = useState<"INR" | "USD">(defaultCurrency);

  return (
    <div className="space-y-8">
      {/* Controls bar: Monthly/Annual toggle + Region INR/USD selector */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
        <div
          className="inline-flex items-center rounded-full border border-[#E8EAF0] dark:border-slate-700 bg-white dark:bg-[#131622] p-1 shadow-soft"
          role="group"
          aria-label="Billing interval"
        >
          <button
            type="button"
            onClick={() => setInterval("monthly")}
            className={cn(
              "relative rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
              interval === "monthly" ? "text-white" : "text-[#737789] hover:text-[#171923] dark:text-slate-400"
            )}
          >
            {interval === "monthly" && (
              <motion.span
                layoutId="billing-interval-pill"
                className="absolute inset-0 rounded-full bg-[#635BFF]"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
              />
            )}
            <span className="relative z-10">Monthly</span>
          </button>
          <button
            type="button"
            onClick={() => setInterval("annual")}
            className={cn(
              "relative inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
              interval === "annual" ? "text-white" : "text-[#737789] hover:text-[#171923] dark:text-slate-400"
            )}
          >
            {interval === "annual" && (
              <motion.span
                layoutId="billing-interval-pill"
                className="absolute inset-0 rounded-full bg-[#635BFF]"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
              />
            )}
            <span className="relative z-10">Annual</span>
            <span
              className={cn(
                "relative z-10 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                interval === "annual"
                  ? "bg-white/20 text-white"
                  : "bg-[#EEF0FF] text-[#635BFF] dark:bg-[#635BFF]/20 dark:text-indigo-300"
              )}
            >
              Save ~16%
            </span>
          </button>
        </div>

        <div
          className="inline-flex items-center rounded-full border border-[#E8EAF0] dark:border-slate-700 bg-white dark:bg-[#131622] p-1 text-xs font-medium shadow-soft"
          role="group"
          aria-label="Billing currency"
        >
          <button
            type="button"
            onClick={() => setCurrency("INR")}
            className={cn(
              "rounded-full px-3 py-1.5 transition",
              currency === "INR"
                ? "bg-[#171923] text-white dark:bg-white dark:text-[#171923]"
                : "text-[#737789] hover:text-[#171923] dark:text-slate-400"
            )}
          >
            India (INR ₹)
          </button>
          <button
            type="button"
            onClick={() => setCurrency("USD")}
            className={cn(
              "rounded-full px-3 py-1.5 transition",
              currency === "USD"
                ? "bg-[#171923] text-white dark:bg-white dark:text-[#171923]"
                : "text-[#737789] hover:text-[#171923] dark:text-slate-400"
            )}
          >
            International (USD $)
          </button>
        </div>
      </div>

      {/* Pricing cards grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        {plans.map((plan) => {
          const price = plan.prices.find((p) => p.currency === currency && p.interval === interval);
          const isCurrent = currentPlanCode === plan.code;
          const isLoading = loadingPlanCode === plan.code;

          return (
            <motion.div
              key={plan.code}
              layout
              className={cn(
                "relative flex flex-col rounded-[14px] border p-6 transition-shadow",
                plan.is_popular
                  ? "border-[#635BFF] bg-white dark:bg-[#151829] shadow-card ring-1 ring-[#635BFF]/20"
                  : "border-[#E8EAF0] dark:border-slate-800 bg-white dark:bg-[#131622] shadow-soft"
              )}
            >
              {plan.is_popular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#635BFF] px-3 py-1 text-[11px] font-semibold tracking-wide text-white shadow-sm">
                    <Sparkles className="h-3 w-3" />
                    MOST POPULAR
                  </span>
                </div>
              )}

              <div className="mb-6">
                <h3 className="text-lg font-semibold text-[#171923] dark:text-white">{plan.name}</h3>
                <p className="mt-1.5 text-sm text-[#737789] dark:text-slate-400 min-h-[40px]">{plan.tagline}</p>
              </div>

              <div className="mb-6">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-4xl font-bold tracking-tight text-[#171923] dark:text-white">
                    {price?.display_amount ?? "—"}
                  </span>
                  <span className="text-sm text-[#737789] dark:text-slate-400">
                    {price && price.amount_minor === 0
                      ? "forever"
                      : interval === "annual"
                        ? "/ year"
                        : "/ month"}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#737789] dark:text-slate-400 h-4">
                  {price && price.amount_minor > 0 && interval === "annual"
                    ? `Billed annually (${price.annual_savings_percent ?? 16}% savings)`
                    : price && price.amount_minor === 0
                      ? "No credit card required"
                      : currency === "USD"
                        ? "International cards supported"
                        : "UPI, Indian cards & recurring methods"}
                </p>
              </div>

              <button
                type="button"
                disabled={isCurrent || isLoading}
                onClick={() => onSelectPlan(plan, interval, currency)}
                className={cn(
                  "w-full mb-6 inline-flex items-center justify-center gap-1.5 rounded-[10px] px-4 py-2.5 text-sm font-medium transition",
                  plan.is_popular
                    ? "bg-[#635BFF] hover:bg-[#5145E5] text-white shadow-sm"
                    : "bg-[#F8F9FC] dark:bg-slate-800 hover:bg-[#EEF0FF] dark:hover:bg-slate-700 text-[#171923] dark:text-white border border-[#E8EAF0] dark:border-slate-700",
                  (isCurrent || isLoading) && "opacity-60 cursor-not-allowed"
                )}
              >
                {isCurrent ? "Current Plan" : isLoading ? "Preparing checkout..." : plan.cta}
                {!isCurrent && !isLoading && <ArrowUpRight className="h-4 w-4" />}
              </button>

              <div className="border-t border-[#E8EAF0] dark:border-slate-800 pt-5 flex-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#737789] dark:text-slate-400 mb-3">
                  {plan.name.toUpperCase()} INCLUDES
                </p>
                <ul className="space-y-2.5">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5 text-sm text-[#171923] dark:text-slate-200">
                      <Check className="h-4 w-4 text-[#635BFF] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
