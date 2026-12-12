type StripeObject = Record<string, unknown>;

const WORKSPACE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function stripeSecretKey(): string {
  const key = process.env["STRIPE_SECRET_KEY"];
  if (!key || !key.startsWith("sk_test_")) {
    throw new Error("Stripe test billing is not configured. Add a Stripe test secret key.");
  }
  return key;
}

function proPriceId(): string {
  const priceId = process.env["STRIPE_PRO_PRICE_ID"];
  if (!priceId || !priceId.startsWith("price_")) {
    throw new Error("Stripe test billing is not configured. Add the Pro test price ID.");
  }
  return priceId;
}

export function stripeWebhookSecret(): string {
  const secret = process.env["STRIPE_WEBHOOK_SECRET"];
  if (!secret || !secret.startsWith("whsec_")) {
    throw new Error("Stripe webhook is not configured.");
  }
  return secret;
}

function appBaseUrl(): string {
  const value = process.env["APP_BASE_URL"];
  if (!value) throw new Error("Set APP_BASE_URL to the demo app URL before using Stripe Checkout.");

  const url = new URL(value);
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if ((url.protocol !== "https:" && !local) || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("APP_BASE_URL must be an HTTPS origin (HTTP is allowed only for localhost).");
  }
  return url.origin;
}

async function stripeRequest(path: string, method: "GET" | "POST", form?: URLSearchParams): Promise<StripeObject> {
  const key = stripeSecretKey();
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      ...(form && { "Content-Type": "application/x-www-form-urlencoded" }),
    },
    ...(form && { body: form }),
  });
  const result: unknown = await response.json();
  if (!response.ok || !isRecord(result)) {
    console.error("[billing] Stripe API request failed", response.status);
    throw new Error("Stripe could not complete this billing request. Check the demo Stripe configuration.");
  }
  return result;
}

function supabaseCredentials() {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!url || !key) throw new Error("Server-side Supabase credentials are required for billing.");
  return { url: url.replace(/\/+$/, ""), key };
}

function supabaseHeaders(key: string): Record<string, string> {
  return {
    apikey: key,
    ...(!key.startsWith("sb_publishable_") && !key.startsWith("sb_secret_")
      ? { Authorization: `Bearer ${key}` }
      : {}),
  };
}

async function workspaceStripeCustomer(workspaceId: string): Promise<string | null> {
  const { url, key } = supabaseCredentials();
  const response = await fetch(
    `${url}/rest/v1/workspace_billing?workspace_id=eq.${encodeURIComponent(workspaceId)}&select=stripe_customer_id`,
    { headers: supabaseHeaders(key) },
  );
  if (!response.ok) {
    console.error("[billing] Could not read Stripe customer from Supabase", response.status);
    throw new Error("Could not load billing details.");
  }
  const result: unknown = await response.json();
  if (Array.isArray(result) && result.length === 0) return null;
  const row = Array.isArray(result) ? result[0] : null;
  if (!isRecord(row)) {
    throw new Error("Workspace billing details were not found.");
  }
  const customerId = row["stripe_customer_id"];
  return typeof customerId === "string" ? customerId : null;
}

export async function createStripeCheckout(workspaceId: string, expectedPriceCents: number): Promise<string> {
  const priceId = proPriceId();
  const origin = appBaseUrl();
  stripeSecretKey();
  const price = await stripeRequest(`prices/${encodeURIComponent(priceId)}`, "GET");
  const recurring = price["recurring"];
  if (
    price["unit_amount"] !== expectedPriceCents ||
    price["currency"] !== "usd" ||
    !isRecord(recurring) ||
    recurring["interval"] !== "month" ||
    recurring["interval_count"] !== 1
  ) {
    throw new Error("The configured Stripe test price must match the Pro plan's monthly USD price.");
  }
  const customerId = await workspaceStripeCustomer(workspaceId);
  const form = new URLSearchParams({
    mode: "subscription",
    "line_items[0][price]": priceId,
    "line_items[0][quantity]": "1",
    client_reference_id: workspaceId,
    "metadata[workspace_id]": workspaceId,
    "subscription_data[metadata][workspace_id]": workspaceId,
    success_url: `${origin}/billing?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/billing?checkout=cancelled`,
  });
  if (customerId) form.set("customer", customerId);

  const session = await stripeRequest("checkout/sessions", "POST", form);
  const checkoutUrl = session["url"];
  if (typeof checkoutUrl !== "string" || !checkoutUrl.startsWith("https://checkout.stripe.com/")) {
    throw new Error("Stripe did not return a valid Checkout URL.");
  }
  return checkoutUrl;
}

export async function createStripePortal(workspaceId: string): Promise<string> {
  stripeSecretKey();
  const origin = appBaseUrl();
  const customerId = await workspaceStripeCustomer(workspaceId);
  if (!customerId) throw new Error("No Stripe customer is linked to this workspace yet.");

  const form = new URLSearchParams({
    customer: customerId,
    return_url: `${origin}/billing`,
  });
  const session = await stripeRequest("billing_portal/sessions", "POST", form);
  const portalUrl = session["url"];
  if (typeof portalUrl !== "string" || !portalUrl.startsWith("https://billing.stripe.com/")) {
    throw new Error("Stripe did not return a valid billing portal URL.");
  }
  return portalUrl;
}

export async function syncStripeSubscription(subscriptionId: string): Promise<void> {
  const expectedPriceId = proPriceId();
  let subscription = await stripeRequest(`subscriptions/${encodeURIComponent(subscriptionId)}`, "GET");
  const workspaceId = subscriptionWorkspaceId(subscription);
  if (typeof workspaceId !== "string" || !WORKSPACE_ID.test(workspaceId)) {
    throw new Error("Stripe subscription is missing valid workspace metadata.");
  }

  if (!hasProPrice(subscription, expectedPriceId)) {
    console.error("[billing] Ignoring subscription with an unexpected price", subscriptionId);
    return;
  }

  const initialStatus = subscription["status"];
  const customer = subscription["customer"];
  const customerId = typeof customer === "string" ? customer : isRecord(customer) ? customer["id"] : null;
  if (
    typeof initialStatus === "string" &&
    initialStatus !== "active" &&
    initialStatus !== "trialing" &&
    typeof customerId === "string"
  ) {
    const siblings = await stripeRequest(
      `subscriptions?customer=${encodeURIComponent(customerId)}&status=all&limit=100`,
      "GET",
    );
    const rows = siblings["data"];
    if (!Array.isArray(rows)) throw new Error("Stripe returned an invalid subscription list.");
    const activeSibling = rows.find(
      (row) =>
        isRecord(row) &&
        subscriptionWorkspaceId(row) === workspaceId &&
        hasProPrice(row, expectedPriceId) &&
        (row["status"] === "active" || row["status"] === "trialing"),
    );
    if (isRecord(activeSibling)) subscription = activeSibling;
  }

  const status = subscription["status"];
  if (typeof status !== "string") throw new Error("Stripe subscription has no status.");
  const periodEnd = subscription["current_period_end"];
  const currentPeriodEnd =
    typeof periodEnd === "number" && Number.isFinite(periodEnd) ? new Date(periodEnd * 1000).toISOString() : null;
  const effectiveCustomer = subscription["customer"];
  const effectiveCustomerId =
    typeof effectiveCustomer === "string" ? effectiveCustomer : isRecord(effectiveCustomer) ? effectiveCustomer["id"] : null;

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: updatedWorkspace, error: planError } = await supabaseAdmin
    .from("workspaces")
    .update({ plan: status === "active" || status === "trialing" ? "pro" : "free" })
    .eq("id", workspaceId)
    .select("id")
    .maybeSingle();
  if (planError || !updatedWorkspace) {
    console.error("[billing] Could not update verified subscription plan", planError);
    throw new Error("Could not update the workspace plan.");
  }

  const { url, key } = supabaseCredentials();
  const response = await fetch(`${url}/rest/v1/workspace_billing?on_conflict=workspace_id`, {
    method: "POST",
    headers: {
      ...supabaseHeaders(key),
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=representation",
    },
    body: JSON.stringify({
      workspace_id: workspaceId,
      stripe_customer_id: typeof effectiveCustomerId === "string" ? effectiveCustomerId : null,
      stripe_subscription_id: typeof subscription["id"] === "string" ? subscription["id"] : subscriptionId,
      stripe_subscription_status: status,
      stripe_current_period_end: currentPeriodEnd,
      updated_at: new Date().toISOString(),
    }),
  });
  const updated: unknown = await response.json();
  if (!response.ok || !Array.isArray(updated) || updated.length !== 1) {
    console.error("[billing] Could not apply verified Stripe subscription", response.status);
    throw new Error("Could not update the workspace billing status.");
  }
}

function subscriptionWorkspaceId(subscription: StripeObject): unknown {
  const metadata = subscription["metadata"];
  return isRecord(metadata) ? metadata["workspace_id"] : undefined;
}

function hasProPrice(subscription: StripeObject, expectedPriceId: string): boolean {
  const items = subscription["items"];
  const rows = isRecord(items) ? items["data"] : undefined;
  return (
    Array.isArray(rows) &&
    rows.some((item) => {
      if (!isRecord(item)) return false;
      const price = item["price"];
      return isRecord(price) && price["id"] === expectedPriceId;
    })
  );
}

export function isRecord(value: unknown): value is StripeObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
