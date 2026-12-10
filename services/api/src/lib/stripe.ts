import Stripe from "stripe";
import type { WorkspacePlan } from "@doable/shared";

// ─── Stripe Client ─────────────────────────────────────────
const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY;
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET ?? "";

if (!STRIPE_SECRET_KEY) {
  console.warn("⚠ STRIPE_SECRET_KEY not set — billing features will be unavailable.");
}

export const stripe = STRIPE_SECRET_KEY
  ? new Stripe(STRIPE_SECRET_KEY, { typescript: true })
  : (null as unknown as Stripe);

// ─── Plan Definitions ──────────────────────────────────────
export interface PlanDefinition {
  id: WorkspacePlan;
  name: string;
  description: string;
  priceMonthly: number | null;
  priceYearly: number | null;
  contactSales?: boolean;
  stripePriceIdMonthly: string | null;
  stripePriceIdYearly: string | null;
  features: string[];
  dailyCredits: number;
  monthlyCredits: number;
  maxProjects: number;
  maxMembers: number;
}

export const PLANS: PlanDefinition[] = [
  {
    id: "free",
    name: "Free",
    description: "For personal projects and experimentation",
    priceMonthly: 0,
    priceYearly: 0,
    stripePriceIdMonthly: null,
    stripePriceIdYearly: null,
    features: [
      "3 projects",
      "512 MB storage",
      "5 daily AI credits",
      "Community support",
      "Kxai bot subdomain",
    ],
    dailyCredits: 5,
    monthlyCredits: 0,
    maxProjects: 3,
    maxMembers: 1,
  },
  {
    id: "pro",
    name: "Pro",
    description: "For professionals and small teams",
    priceMonthly: 19,
    priceYearly: 182,
    stripePriceIdMonthly: process.env.STRIPE_PRO_MONTHLY_PRICE_ID ?? "price_1UkpiC7S4YHMr4u8AVreVUWh",
    stripePriceIdYearly: process.env.STRIPE_PRO_YEARLY_PRICE_ID ?? "price_1Ukpjd7S4YHMr4u8gWlkcDnh",
    features: [
      "25 projects",
      "25 GB storage",
      "10 daily AI credits",
      "500 monthly AI credits",
      "Custom domains",
      "Analytics",
      "5 team members",
    ],
    dailyCredits: 10,
    monthlyCredits: 500,
    maxProjects: 25,
    maxMembers: 5,
  },
  {
    id: "business",
    name: "Business",
    description: "For growing teams and organizations",
    priceMonthly: 79,
    priceYearly: 758,
    stripePriceIdMonthly: process.env.STRIPE_BUSINESS_MONTHLY_PRICE_ID ?? "price_1UkpiD7S4YHMr4u8Cab4b8Uv",
    stripePriceIdYearly: process.env.STRIPE_BUSINESS_YEARLY_PRICE_ID ?? "price_1Ukpje7S4YHMr4u8Fpq90c19",
    features: [
      "100 projects",
      "100 GB storage",
      "40 daily AI credits",
      "3,000 monthly AI credits",
      "Custom domains",
      "Advanced analytics",
      "25 team members",
      "Priority support",
    ],
    dailyCredits: 40,
    monthlyCredits: 3000,
    maxProjects: 100,
    maxMembers: 25,
  },
  {
    id: "enterprise",
    name: "Enterprise",
    description: "For large organizations with custom needs",
    priceMonthly: null,
    priceYearly: null,
    stripePriceIdMonthly: null,
    stripePriceIdYearly: null,
    features: [
      "Unlimited projects",
      "Unlimited AI credits",
      "Custom domains",
      "Enterprise analytics",
      "Unlimited team members",
      "Priority support",
      "SLA & dedicated CSM",
    ],
    dailyCredits: Infinity,
    monthlyCredits: Infinity,
    maxProjects: Infinity,
    maxMembers: Infinity,
    contactSales: true,
  },
];

export function getPlanById(planId: string): PlanDefinition | undefined {
  return PLANS.find((p) => p.id === planId);
}

// ─── Checkout Session ──────────────────────────────────────
export async function createCheckoutSession(opts: {
  customerId: string;
  priceId: string;
  workspaceId: string;
  successUrl: string;
  cancelUrl: string;
}): Promise<Stripe.Checkout.Session> {
  return stripe.checkout.sessions.create({
    customer: opts.customerId,
    mode: "subscription",
    line_items: [{ price: opts.priceId, quantity: 1 }],
    success_url: opts.successUrl,
    cancel_url: opts.cancelUrl,
    metadata: { workspaceId: opts.workspaceId },
    subscription_data: {
      metadata: { workspaceId: opts.workspaceId },
    },
  });
}

// ─── Customer Portal ───────────────────────────────────────
export async function createPortalSession(opts: {
  customerId: string;
  returnUrl: string;
}): Promise<Stripe.BillingPortal.Session> {
  return stripe.billingPortal.sessions.create({
    customer: opts.customerId,
    return_url: opts.returnUrl,
  });
}

// ─── Customer Management ───────────────────────────────────
export async function createCustomer(opts: {
  email: string;
  name?: string;
  workspaceId: string;
}): Promise<Stripe.Customer> {
  return stripe.customers.create({
    email: opts.email,
    name: opts.name,
    metadata: { workspaceId: opts.workspaceId },
  });
}

// ─── Top-up (one-time credits purchase) ────────────────────
export async function createTopUpSession(opts: {
  customerId: string;
  amount: number; // cents
  credits: number;
  workspaceId: string;
  successUrl: string;
  cancelUrl: string;
}): Promise<Stripe.Checkout.Session> {
  return stripe.checkout.sessions.create({
    customer: opts.customerId,
    mode: "payment",
    line_items: [
      {
        price_data: {
          currency: "usd",
          product_data: {
            name: `${opts.credits} AI Credits`,
            description: "One-time credit top-up for Kxai bot",
            // Managed Payments requires the tax code on the product in the
            // request itself — the Stripe Tax-settings account default
            // (also txcd_10103000) does NOT satisfy it, which is why top-ups
            // failed with "the product tax code is missing" even after the
            // account default was set. SaaS–personal, same code as the Pro
            // catalog product.
            tax_code: "txcd_10103000",
          },
          unit_amount: opts.amount,
        },
        quantity: 1,
      },
    ],
    success_url: opts.successUrl,
    cancel_url: opts.cancelUrl,
    metadata: {
      workspaceId: opts.workspaceId,
      credits: String(opts.credits),
      type: "top_up",
    },
  });
}

// ─── Webhook Verification ──────────────────────────────────
export async function constructWebhookEvent(
  payload: string | Buffer,
  signature: string
): Promise<Stripe.Event> {
  if (STRIPE_WEBHOOK_SECRET) {
    return stripe.webhooks.constructEvent(payload, signature, STRIPE_WEBHOOK_SECRET);
  }
  // No webhook secret set: fetch the event back from Stripe by its id,
  // so only real Stripe events are ever processed.
  const parsed = JSON.parse(payload.toString()) as { id?: string };
  if (!parsed.id || !parsed.id.startsWith("evt_")) {
    throw new Error("Invalid Stripe event payload");
  }
  return stripe.events.retrieve(parsed.id);
}

export async function cancelSubscription(subscriptionId: string): Promise<void> {
  await stripe.subscriptions.cancel(subscriptionId);
}

// ─── Subscription management (custom in-app billing page) ──
// Used by the /billing/subscription, /billing/change-plan,
// /billing/cancel-subscription, /billing/resume-subscription,
// /billing/payment-method and /billing/invoices routes so the app can
// manage subscriptions itself instead of sending users to the hosted
// portal. None of these create or modify prices — plan changes only
// ever reference the price IDs already configured on PLANS above.

export async function retrieveSubscription(
  subscriptionId: string
): Promise<Stripe.Subscription> {
  return stripe.subscriptions.retrieve(subscriptionId);
}

export async function changeSubscriptionPrice(opts: {
  subscriptionId: string;
  itemId: string;
  priceId: string;
}): Promise<Stripe.Subscription> {
  return stripe.subscriptions.update(opts.subscriptionId, {
    items: [{ id: opts.itemId, price: opts.priceId }],
    // Prorate the difference so an upgrade charges (and a downgrade
    // credits) only the unused remainder of the current period.
    proration_behavior: "create_prorations",
  });
}

export async function setSubscriptionCancelAtPeriodEnd(
  subscriptionId: string,
  cancelAtPeriodEnd: boolean
): Promise<Stripe.Subscription> {
  return stripe.subscriptions.update(subscriptionId, {
    cancel_at_period_end: cancelAtPeriodEnd,
  });
}

export interface CustomerInvoice {
  id: string;
  number: string | null;
  description: string | null;
  amountCents: number;
  currency: string;
  status: string;
  createdAt: string;
  hostedInvoiceUrl: string | null;
  invoicePdf: string | null;
}

export async function listCustomerInvoices(
  customerId: string,
  limit = 24
): Promise<CustomerInvoice[]> {
  const list = await stripe.invoices.list({ customer: customerId, limit });
  return list.data.map((inv) => ({
    id: inv.id,
    number: inv.number ?? null,
    description: inv.description ?? null,
    amountCents: inv.amount_paid || inv.amount_due || 0,
    currency: inv.currency,
    status: inv.status ?? "unknown",
    createdAt: new Date(inv.created * 1000).toISOString(),
    hostedInvoiceUrl: inv.hosted_invoice_url ?? null,
    invoicePdf: inv.invoice_pdf ?? null,
  }));
}

export interface CustomerPaymentMethod {
  brand: string;
  last4: string;
  expMonth: number;
  expYear: number;
}

export async function getCustomerDefaultPaymentMethod(
  customerId: string
): Promise<CustomerPaymentMethod | null> {
  const customer = await stripe.customers.retrieve(customerId, {
    expand: ["invoice_settings.default_payment_method"],
  });
  if (customer.deleted) return null;

  const expanded = customer.invoice_settings?.default_payment_method;
  if (expanded && typeof expanded !== "string" && expanded.card) {
    return {
      brand: expanded.card.brand,
      last4: expanded.card.last4,
      expMonth: expanded.card.exp_month,
      expYear: expanded.card.exp_year,
    };
  }

  // Fall back to the first card on file (subscriptions created through
  // Checkout attach the card to the customer without always setting it
  // as the invoice default).
  const methods = await stripe.paymentMethods.list({
    customer: customerId,
    type: "card",
    limit: 1,
  });
  const first = methods.data[0];
  if (first?.card) {
    return {
      brand: first.card.brand,
      last4: first.card.last4,
      expMonth: first.card.exp_month,
      expYear: first.card.exp_year,
    };
  }
  return null;
}

// ─── Automatic Stripe setup (runs at startup) ──────────────
// Creates or reuses the Pro and Business products, their four prices and the
// billing webhook using only STRIPE_SECRET_KEY. In test mode it also archives
// old Doable/Kxai test products and removes old webhooks for this API.
const KXAI_WEBHOOK_URL =
  process.env.STRIPE_WEBHOOK_URL || "https://api.kxaibot.com/billing/webhook";

const KXAI_WEBHOOK_EVENTS = [
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
] as const;

const KXAI_PRICES = [
  { plan: "pro", interval: "month", lookupKey: "kxai_pro_monthly", amount: 1900 },
  { plan: "pro", interval: "year", lookupKey: "kxai_pro_yearly", amount: 18200 },
  { plan: "business", interval: "month", lookupKey: "kxai_business_monthly", amount: 7900 },
  { plan: "business", interval: "year", lookupKey: "kxai_business_yearly", amount: 75800 },
] as const;

export async function bootstrapStripe(): Promise<void> {
  if (!STRIPE_SECRET_KEY) return;
  const testMode = /^(sk|rk)_test_/.test(STRIPE_SECRET_KEY);

  const products = await stripe.products.list({ active: true, limit: 100 });
  const productIds: Record<string, string> = {};
  for (const planId of ["pro", "business"]) {
    const def = getPlanById(planId);
    let product = products.data.find((p) => p.metadata?.kxai_plan === planId);
    if (!product) {
      product = await stripe.products.create({
        name: `Kxai bot ${def?.name ?? planId}`,
        description: def?.description,
        metadata: { kxai_plan: planId },
      });
      console.log(`[stripe-bootstrap] created product ${product.id} (${planId})`);
    }
    productIds[planId] = product.id;
  }

  const existing = await stripe.prices.list({
    lookup_keys: KXAI_PRICES.map((p) => p.lookupKey),
    active: true,
    limit: 10,
  });
  for (const spec of KXAI_PRICES) {
    let price = existing.data.find(
      (p) => p.lookup_key === spec.lookupKey && p.unit_amount === spec.amount
    );
    if (!price) {
      price = await stripe.prices.create({
        product: productIds[spec.plan] as string,
        currency: "usd",
        unit_amount: spec.amount,
        recurring: { interval: spec.interval },
        lookup_key: spec.lookupKey,
        transfer_lookup_key: true,
      });
      console.log(`[stripe-bootstrap] created price ${price.id} (${spec.lookupKey})`);
    }
    const plan = getPlanById(spec.plan);
    if (plan && spec.interval === "month" && !plan.stripePriceIdMonthly) {
      plan.stripePriceIdMonthly = price.id;
    }
    if (plan && spec.interval === "year" && !plan.stripePriceIdYearly) {
      plan.stripePriceIdYearly = price.id;
    }
  }

  const endpoints = await stripe.webhookEndpoints.list({ limit: 100 });
  let ours = endpoints.data.find((e) => e.url === KXAI_WEBHOOK_URL);
  if (ours) {
    ours = await stripe.webhookEndpoints.update(ours.id, {
      enabled_events: [...KXAI_WEBHOOK_EVENTS],
      disabled: false,
    });
  } else {
    ours = await stripe.webhookEndpoints.create({
      url: KXAI_WEBHOOK_URL,
      enabled_events: [...KXAI_WEBHOOK_EVENTS],
      description: "Kxai bot billing",
    });
    console.log(`[stripe-bootstrap] created webhook ${ours.id}`);
  }

  if (testMode) {
    for (const p of products.data) {
      if (!p.metadata?.kxai_plan && /doable|kxai/i.test(p.name)) {
        await stripe.products.update(p.id, { active: false });
        console.log(`[stripe-bootstrap] archived old test product ${p.id}`);
      }
    }
    for (const e of endpoints.data) {
      if (e.id !== ours.id && /doable|kxaibot/i.test(e.url)) {
        await stripe.webhookEndpoints.del(e.id);
        console.log(`[stripe-bootstrap] removed old test webhook ${e.id}`);
      }
    }
  }

  const pro = getPlanById("pro");
  const business = getPlanById("business");
  console.log(
    `[stripe-bootstrap] ready, ${testMode ? "test" : "live"} mode. ` +
      `pro ${pro?.stripePriceIdMonthly}/${pro?.stripePriceIdYearly}, ` +
      `business ${business?.stripePriceIdMonthly}/${business?.stripePriceIdYearly}, ` +
      `webhook ${ours.id} -> ${KXAI_WEBHOOK_URL}`
  );
}

if (STRIPE_SECRET_KEY) {
  setTimeout(() => {
    bootstrapStripe().catch((err) =>
      console.error("[stripe-bootstrap] failed:", err instanceof Error ? err.message : err)
    );
  }, 3000);
}
