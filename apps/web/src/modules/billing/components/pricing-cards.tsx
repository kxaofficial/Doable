"use client";

import { useState } from "react";
import { Check, Sparkles, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Plan } from "../hooks/use-billing";

interface PricingCardsProps {
  plans: Plan[];
  currentPlan?: string;
  onSelect: (planId: string, interval: "monthly" | "yearly") => void;
  loading?: boolean;
  /**
   * When the workspace already has a Stripe subscription, selecting a
   * plan switches the existing subscription in place (handled by the
   * parent's onSelect) — the buttons then read Switch / Downgrade
   * instead of always saying Upgrade, and the current plan stays
   * selectable on its other interval so monthly ↔ yearly switches work.
   */
  switchMode?: boolean;
  currentInterval?: "monthly" | "yearly" | null;
}

const TIER_RANK: Record<string, number> = {
  free: 0,
  pro: 1,
  business: 2,
  enterprise: 3,
};

export function PricingCards({
  plans,
  currentPlan = "free",
  onSelect,
  loading,
  switchMode = false,
  currentInterval = null,
}: PricingCardsProps) {
  const [interval, setInterval] = useState<"monthly" | "yearly">("monthly");

  return (
    <div className="space-y-6">
      {/* Interval Toggle */}
      <div className="flex items-center justify-center">
        <div className="inline-flex rounded-lg border border-border bg-card p-1">
          <button
            onClick={() => setInterval("monthly")}
            className={cn(
              "rounded-md px-4 py-2 text-sm font-medium transition-all",
              interval === "monthly"
                ? "bg-brand-600 text-white shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Monthly
          </button>
          <button
            onClick={() => setInterval("yearly")}
            className={cn(
              "rounded-md px-4 py-2 text-sm font-medium transition-all",
              interval === "yearly"
                ? "bg-brand-600 text-white shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Yearly
            <span className="ml-1.5 rounded-full bg-green-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-green-400">
              -20%
            </span>
          </button>
        </div>
      </div>

      {/* Cards */}
      <div className="grid gap-6 md:grid-cols-3">
        {plans.map((plan) => {
          const isCurrent = plan.id === currentPlan;
          const isPopular = plan.id === "pro";
          const price =
            interval === "yearly" ? plan.priceYearly / 12 : plan.priceMonthly;

          const isCurrentInterval =
            isCurrent &&
            (!switchMode || currentInterval == null || currentInterval === interval);
          let buttonLabel: string;
          let buttonDisabled = !!loading;
          if (isCurrentInterval) {
            buttonLabel = "Current Plan";
            buttonDisabled = true;
          } else if (plan.contactSales || plan.id === "enterprise") {
            buttonLabel = "Contact Sales";
            buttonDisabled = true;
          } else if (plan.id === "free") {
            buttonLabel = "Free Forever";
            buttonDisabled = true;
          } else if (switchMode && isCurrent) {
            buttonLabel = `Switch to ${interval === "yearly" ? "Yearly" : "Monthly"}`;
          } else if (
            switchMode &&
            (TIER_RANK[plan.id] ?? 0) < (TIER_RANK[currentPlan] ?? 0)
          ) {
            buttonLabel = `Downgrade to ${plan.name}`;
          } else {
            buttonLabel = `Upgrade to ${plan.name}`;
          }

          return (
            <div
              key={plan.id}
              className={cn(
                "relative flex flex-col rounded-xl border p-6 transition-all",
                isPopular
                  ? "border-brand-500/50 bg-brand-500/5 shadow-lg shadow-brand-500/10"
                  : "border-border bg-card",
                isCurrent && "ring-1 ring-brand-500/30"
              )}
            >
              {isPopular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <div className="inline-flex items-center gap-1 rounded-full bg-brand-600 px-3 py-1 text-xs font-medium text-white shadow-sm">
                    <Sparkles className="h-3 w-3" />
                    Most Popular
                  </div>
                </div>
              )}

              <div className="mb-4">
                <h3 className="text-lg font-semibold text-foreground">{plan.name}</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {plan.description}
                </p>
              </div>

              <div className="mb-6">
                <span className="text-4xl font-bold text-foreground">
                  ${Math.round(price)}
                </span>
                {plan.priceMonthly > 0 && (
                  <span className="text-muted-foreground">/mo</span>
                )}
                {interval === "yearly" && plan.priceYearly > 0 && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Billed ${plan.priceYearly}/year
                  </p>
                )}
                {plan.priceMonthly === 0 && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Free forever
                  </p>
                )}
              </div>

              <ul className="mb-6 flex-1 space-y-2.5">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2.5 text-sm">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-400" />
                    <span className="text-foreground">{feature}</span>
                  </li>
                ))}
              </ul>

              <button
                onClick={() => onSelect(plan.id, interval)}
                disabled={buttonDisabled}
                className={cn(
                  "w-full rounded-lg px-4 py-2.5 text-sm font-medium transition-all",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
                  "disabled:pointer-events-none disabled:opacity-75",
                  isPopular
                    ? "bg-brand-600 text-white hover:bg-brand-500 shadow-sm"
                    : "border border-border bg-secondary text-foreground hover:bg-accent"
                )}
              >
                {loading ? (
                  <Loader2 className="mx-auto h-4 w-4 animate-spin" />
                ) : (
                  buttonLabel
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
