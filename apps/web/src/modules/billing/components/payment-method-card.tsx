"use client";

import { CreditCard, Loader2, Pencil } from "lucide-react";
import type { PaymentMethodInfo } from "../hooks/use-billing";

interface PaymentMethodCardProps {
  paymentMethod: PaymentMethodInfo | null;
  loading?: boolean;
  actionLoading?: boolean;
  onUpdate: () => void;
}

function brandLabel(brand: string): string {
  return brand.charAt(0).toUpperCase() + brand.slice(1);
}

export function PaymentMethodCard({
  paymentMethod,
  loading,
  actionLoading,
  onUpdate,
}: PaymentMethodCardProps) {
  if (loading) {
    return (
      <div className="h-44 animate-pulse rounded-xl border border-border bg-card" />
    );
  }

  return (
    <section className="flex flex-col rounded-xl border border-border bg-card p-6">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        Payment Method
      </p>

      {paymentMethod ? (
        <div className="mt-4 flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brand-500/10">
            <CreditCard className="h-5 w-5 text-brand-400" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">
              {brandLabel(paymentMethod.brand)} ending in {paymentMethod.last4}
            </p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Expires {String(paymentMethod.expMonth).padStart(2, "0")} /{" "}
              {paymentMethod.expYear}
            </p>
          </div>
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">
          No payment method on file. One will be saved when you subscribe to a
          paid plan.
        </p>
      )}

      <div className="mt-auto pt-5">
        <button
          onClick={onUpdate}
          disabled={actionLoading}
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-secondary px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
        >
          {actionLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Pencil className="h-4 w-4" />
          )}
          {paymentMethod ? "Update card" : "Add via subscription portal"}
        </button>
      </div>
    </section>
  );
}
