import { createFileRoute } from "@tanstack/react-router";
import { verifyStripeSignature } from "@/lib/stripe-signature";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export const Route = createFileRoute("/api/stripe/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { stripeWebhookSecret, isRecord, syncStripeSubscription } =
          await import("@/lib/stripe.server");
        let secret: string;
        try {
          secret = stripeWebhookSecret();
        } catch (error) {
          console.error("[stripe webhook] Configuration is missing", error);
          return json(500, { error: "Stripe webhook is not configured." });
        }

        const payload = await request.text();
        if (
          !(await verifyStripeSignature(payload, request.headers.get("stripe-signature"), secret))
        ) {
          return json(400, { error: "Invalid Stripe signature." });
        }

        let event: unknown;
        try {
          event = JSON.parse(payload);
        } catch {
          return json(400, { error: "Invalid webhook payload." });
        }
        if (!isRecord(event) || event["livemode"] !== false || typeof event["type"] !== "string") {
          return json(400, { error: "Only valid Stripe test-mode events are accepted." });
        }

        const eventType = event["type"];
        if (
          eventType !== "checkout.session.completed" &&
          eventType !== "checkout.session.async_payment_succeeded" &&
          eventType !== "customer.subscription.created" &&
          eventType !== "customer.subscription.updated" &&
          eventType !== "customer.subscription.deleted"
        ) {
          return json(200, { received: true });
        }

        const data = event["data"];
        const stripeObject = isRecord(data) ? data["object"] : null;
        if (!isRecord(stripeObject)) return json(400, { error: "Webhook event has no object." });

        const subscriptionValue = eventType.startsWith("checkout.session.")
          ? stripeObject["subscription"]
          : stripeObject["id"];
        const subscriptionId =
          typeof subscriptionValue === "string"
            ? subscriptionValue
            : isRecord(subscriptionValue) && typeof subscriptionValue["id"] === "string"
              ? subscriptionValue["id"]
              : null;
        if (!subscriptionId) return json(200, { received: true });

        try {
          await syncStripeSubscription(subscriptionId);
          return json(200, { received: true });
        } catch (error) {
          console.error("[stripe webhook] Subscription sync failed", error);
          return json(500, { error: "Subscription status could not be updated." });
        }
      },
    },
  },
});
