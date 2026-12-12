// @vitest-environment node
import { describe, expect, it } from "vitest";
import { verifyStripeSignature } from "@/lib/stripe-signature";

const SECRET = "whsec_demo_test_secret";
const PAYLOAD = '{"id":"evt_demo","type":"checkout.session.completed"}';
const NOW = 1_800_000_000;

async function signature(timestamp: number, payload = PAYLOAD, secret = SECRET): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${payload}`)),
  );
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

describe("Stripe webhook signature verification", () => {
  it("accepts a valid recent signature", async () => {
    const sig = await signature(NOW);
    await expect(verifyStripeSignature(PAYLOAD, `t=${NOW},v1=${sig}`, SECRET, NOW)).resolves.toBe(
      true,
    );
  });

  it("rejects altered payloads and stale signatures", async () => {
    const sig = await signature(NOW);
    await expect(
      verifyStripeSignature(`${PAYLOAD} `, `t=${NOW},v1=${sig}`, SECRET, NOW),
    ).resolves.toBe(false);
    await expect(
      verifyStripeSignature(PAYLOAD, `t=${NOW - 301},v1=${sig}`, SECRET, NOW),
    ).resolves.toBe(false);
  });

  it("rejects malformed or missing signature headers", async () => {
    await expect(verifyStripeSignature(PAYLOAD, null, SECRET, NOW)).resolves.toBe(false);
    await expect(verifyStripeSignature(PAYLOAD, `t=${NOW},v1=invalid`, SECRET, NOW)).resolves.toBe(
      false,
    );
    await expect(
      verifyStripeSignature(PAYLOAD, `t=${NOW},v1=${"a".repeat(64)}`, "not-a-webhook-secret", NOW),
    ).resolves.toBe(false);
  });
});
