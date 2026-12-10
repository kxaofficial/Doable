"use client";

import { ExternalLink, FileText, Receipt } from "lucide-react";
import { cn } from "@/lib/utils";
import type { BillingInvoice } from "../hooks/use-billing";

interface InvoicesListProps {
  invoices: BillingInvoice[];
  loading?: boolean;
}

const STATUS_STYLES: Record<string, string> = {
  paid: "bg-green-500/10 text-green-400",
  open: "bg-yellow-500/10 text-yellow-400",
  uncollectible: "bg-red-500/10 text-red-400",
  void: "bg-muted text-muted-foreground",
  draft: "bg-muted text-muted-foreground",
};

function formatMoney(amountCents: number, currency: string): string {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(amountCents / 100);
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function InvoicesList({ invoices, loading }: InvoicesListProps) {
  if (loading) {
    return (
      <div className="space-y-2">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-12 animate-pulse rounded-lg border border-border bg-card"
          />
        ))}
      </div>
    );
  }

  if (invoices.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center">
        <Receipt className="mx-auto h-6 w-6 text-muted-foreground" />
        <p className="mt-2 text-muted-foreground">No invoices yet.</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Invoices for subscription payments and credit top-ups will appear
          here.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[560px] text-sm">
        <thead>
          <tr className="border-b border-border bg-card">
            <th className="px-4 py-3 text-left font-medium text-muted-foreground">
              Date
            </th>
            <th className="px-4 py-3 text-left font-medium text-muted-foreground">
              Invoice
            </th>
            <th className="px-4 py-3 text-left font-medium text-muted-foreground">
              Amount
            </th>
            <th className="px-4 py-3 text-left font-medium text-muted-foreground">
              Status
            </th>
            <th className="px-4 py-3 text-right font-medium text-muted-foreground">
              Links
            </th>
          </tr>
        </thead>
        <tbody>
          {invoices.map((invoice) => (
            <tr
              key={invoice.id}
              className="border-b border-border last:border-0 transition-colors hover:bg-accent"
            >
              <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                {formatDate(invoice.createdAt)}
              </td>
              <td className="px-4 py-3 text-foreground">
                {invoice.number ?? "—"}
                {invoice.description && (
                  <span className="block max-w-[220px] truncate text-xs text-muted-foreground">
                    {invoice.description}
                  </span>
                )}
              </td>
              <td className="whitespace-nowrap px-4 py-3 tabular-nums text-foreground">
                {formatMoney(invoice.amountCents, invoice.currency)}
              </td>
              <td className="px-4 py-3">
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-xs font-semibold capitalize",
                    STATUS_STYLES[invoice.status] ?? STATUS_STYLES.draft,
                  )}
                >
                  {invoice.status}
                </span>
              </td>
              <td className="px-4 py-3">
                <div className="flex items-center justify-end gap-1">
                  {invoice.hostedInvoiceUrl && (
                    <a
                      href={invoice.hostedInvoiceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                      aria-label={`View invoice ${invoice.number ?? ""}`}
                      title="View invoice"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  )}
                  {invoice.invoicePdf && (
                    <a
                      href={invoice.invoicePdf}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                      aria-label={`Download invoice ${invoice.number ?? ""} PDF`}
                      title="Download PDF"
                    >
                      <FileText className="h-4 w-4" />
                    </a>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
