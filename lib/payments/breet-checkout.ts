import { createHmac, timingSafeEqual, randomBytes } from "node:crypto";

import type { BreetCheckout } from "@/types/breet-checkout-types";

const TTL_MS = 24 * 60 * 60 * 1000;

export function newBreetCheckoutLabel(donorId: string, causeId: string) {
  return `${randomBytes(12).toString("hex")}_${donorId}_${causeId}`;
}

function signature(body: string, secret: string) {
  return createHmac("sha256", secret)
    .update(`breet-checkout-v1:${body}`)
    .digest();
}

export function signBreetCheckout(checkout: BreetCheckout, secret: string) {
  if (!secret) throw new Error("Checkout signing is not configured");
  const body = Buffer.from(JSON.stringify(checkout)).toString("base64url");
  return `${body}.${signature(body, secret).toString("base64url")}`;
}

export function verifyBreetCheckout(
  token: string,
  secret: string,
  now = Date.now(),
): BreetCheckout | null {
  if (!secret || !token || token.length > 2048) return null;
  try {
    const [body, mac, extra] = token.split(".");
    if (!body || !mac || extra !== undefined) return null;
    const actual = Buffer.from(mac, "base64url");
    const expected = signature(body, secret);
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
      return null;
    const value = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (
      typeof value.causeId !== "string" ||
      !value.causeId ||
      (value.donorId !== null && typeof value.donorId !== "string") ||
      typeof value.address !== "string" ||
      !value.address ||
      (value.intentId !== undefined &&
        (typeof value.intentId !== "string" || !value.intentId)) ||
      (value.environment !== undefined &&
        !["production", "sandbox"].includes(value.environment)) ||
      !Number.isSafeInteger(value.startedAt) ||
      value.startedAt > now ||
      now - value.startedAt > TTL_MS
    )
      return null;
    return value;
  } catch {
    return null;
  }
}

// Store a keyed fingerprint rather than a second plaintext account number.
export function breetAccountFingerprint(
  environment: string,
  bankId: string,
  account: string,
  secret: string,
) {
  if (!secret || !/^\d{10}$/.test(account))
    throw new Error("Invalid settlement account fingerprint inputs");
  return createHmac("sha256", secret)
    .update(
      JSON.stringify(["breet-beneficiary-v1", environment, bankId, account]),
    )
    .digest("hex");
}
