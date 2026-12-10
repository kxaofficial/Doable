"use client";

import { useState } from "react";
import { CalendarClock, Loader2, RotateCcw, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Plan, SubscriptionDetail } from "../hooks/use-billing";

interface CurrentPlanCardProps {
  detail: SubscriptionDetail | null;
  plans: Plan[];
  fallbackPlanId: string;
  loading?: boolean;
  actionLoading?: boolean;
  onCancel: () => Promise<void> | void;
  onResume: () => Promise<void> | void;
}

const STATUS_STYLES: Record<string, string> = {
  active: "bg-green-500/10 text-green-400",
  trialing: "bg-brand-500/10 text-brand-400",
  past_due: "bg-red-500/10 text-red-400",
  unpaid: "bg-red-500/10 text-red-400",
  canceled: "bg-muted text-muted-foreground",
  none: "bg-muted text-muted-foreground",
};

function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function formatMoney(amountCents: number, currency: string): string {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(amountCents / 100);
}

export function CurrentPlanCard({
  detail,
  plans,
  fallbackPlanId,
  loading,
  actionLoading,
  onCancel,
  onResume,
}: CurrentPlanCardProps) {
  const [confirmingCancel, setConfirmingCancel] = useState(false);

  if (loading) {
    return (
      <div className="h-44 animate-pulse rounded-xl border border-border bg-card" />
    );
  }

  const planId = detail?.planId ?? fallbackPlanId;
  const planDef = plans.find((p) => p.id === planId);
  const planName =
    planDef?.name ?? planId.charAt(0).toUpperCase() + planId.slice(1);
  const status = detail?.status ?? "none";
  const hasSubscription = !!detail?.stripeSubscriptionId && status !== "none";
  const isBypass = detail?.mode === "bypass";

  // Price line: prefer the live Stripe price (what is actually charged);
  // fall back to the plan catalog values from /billing/plans.
  let priceLine: string | null = null;
  if (detail?.amountCents != null && detail.interval) {
    priceLine = `${formatMoney(detail.amountCents, detail.currency ?? "usd")} / ${
      detail.interval === "yearly" ? "year" : "month"
    }`;
  } else if (planDef && planDef.priceMonthly > 0) {
    priceLine =
      detail?.interval === "yearly"
        ? `$${planDef.priceYearly} / year`
        : `$${planDef.priceMonthly} / month`;
  }

  const periodEnd = formatDate(detail?.currentPeriodEnd ?? null);
  const periodStart = formatDate(detail?.currentPeriodStart ?? null);
  const cancelDate = formatDate(detail?.cancelAt ?? null) ?? periodEnd;

  return (
    <section className="rounded-xl border border-border bg-card p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Current Plan
          </p>
          <h2 className="mt-1.5 text-2xl font-bold text-foreground">
            {planName}
          </h2>
          {priceLine && (
            <p className="mt-1 text-sm text-muted-foreground">{priceLine}</p>
          )}
        </div>
        <span
          className={cn(
            "rounded-full px-2.5 py-1 text-xs font-semibold capitalize",
            STATUS_STYLES[status] ?? STATUS_STYLES.none,
          )}
        >
          {status === "none" ? "No subscription" : status.replace(/_/g, " ")}
        </span>
      </div>

      <div className="mt-5 space-y-2 text-sm">
        {hasSubscription && periodEnd && !detail?.cancelAtPeriodEnd && (
          <p className="flex items-center gap-2 text-muted-foreground">
            <CalendarClock className="h-4 w-4 shrink-0 text-brand-400" />
            Renews on {periodEnd}
            {periodStart ? ` · current period started ${periodStart}` : ""}
          </p>
        )}
        {!hasSubscription && (
          <p className="text-muted-foreground">
            {planId === "free"
              ? "You're on the Free plan. Pick a paid plan below whenever you're ready to upgrade."
              : "This plan was assigned to your workspace — there is no paid subscription on file. Pick a plan below to start one."}
          </p>
        )}
        {isBypass && (
          <p className="text-muted-foreground">
            Live billing is disabled in this environment, so subscription
            changes are unavailable here.
          </p>
        )}
      </div>

      {hasSubscription && detail?.cancelAtPeriodEnd && (
        <div className="mt-5 flex flex-col gap-3 rounded-lg border border-yellow-800 bg-yellow-950/50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-yellow-300">
            Your subscription is set to end
            {cancelDate ? ` on ${cancelDate}` : " at the end of this period"}.
            You'll keep full access until then.
          </p>
          {!isBypass && (
            <button
              onClick={() => void onResume()}
              disabled={actionLoading}
              className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {actionLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="h-4 w-4" />
              )}
              Resume subscription
            </button>
          )}
        </div>
      )}

      {hasSubscription && !detail?.cancelAtPeriodEnd && !isBypass && (
        <div className="mt-5 border-t border-border pt-4">
          {confirmingCancel ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted-foreground">
                Cancel at the end of this period? You'll keep access
                {periodEnd ? ` until ${periodEnd}` : ""} and won't be charged
                again.
              </p>
              <div className="flex shrink-0 gap-2">
                <button
                  onClick={() => setConfirmingCancel(false)}
                  disabled={actionLoading}
                  className="rounded-lg border border-border bg-secondary px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Keep my plan
                </button>
                <button
                  onClick={() => {
                    void (async () => {
                      await onCancel();
                      setConfirmingCancel(false);
                    })();
                  }}
                  disabled={actionLoading}
                  className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {actionLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <XCircle className="h-4 w-4" />
                  )}
                  Confirm cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setConfirmingCancel(true)}
              className="text-sm font-medium text-muted-foreground transition-colors hover:text-red-400"
            >
              Cancel subscription
            </button>
          )}
        </div>
      )}
    </section>
  );
}
