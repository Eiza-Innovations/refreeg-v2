import "server-only";
import { safeFetch } from "@/lib/api/http-client";
import { getBreetEnv, getBreetHeaders } from "@/lib/payments/breet";

export function breetEnvironment() {
  const environment = getBreetEnv();
  if (
    environment !== "production" &&
    (environment !== "sandbox" || process.env.BREET_ALLOW_SANDBOX !== "true")
  )
    throw new Error("Invalid Breet environment");
  return environment;
}

export async function providerGet(path: string): Promise<Record<string, any>> {
  const headers = getBreetHeaders();
  if (!headers) throw new Error("Breet credentials missing");
  const response = await safeFetch(
    `${process.env.BREET_BASE_URL || "https://api.breet.io/v1"}${path}`,
    { headers, timeoutMs: 8000 },
  );
  if (!response.ok)
    throw new Error(`Breet verification unavailable (${response.status})`);
  const body = await response.json();
  if (
    !body?.success ||
    !body.data ||
    typeof body.data !== "object" ||
    Array.isArray(body.data)
  )
    throw new Error("Invalid Breet verification response");
  return body.data;
}

export function numberOrNull(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim()))
    return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function normalizeVerifiedTrade(raw: Record<string, any>) {
  const id = typeof raw.id === "string" ? raw.id : "";
  const address = raw.address ?? raw.destinationAddress;
  const walletId = raw.wallet;
  const txHash = raw.txHash;
  const cryptoAmount = numberOrNull(raw.cryptoReceived ?? raw.cryptoAmount);
  const amountUsd = numberOrNull(raw.amountInUSD ?? raw.amountReceived);
  const rate = numberOrNull(raw.rate);
  if (
    !id ||
    typeof address !== "string" ||
    !address ||
    typeof walletId !== "string" ||
    !walletId ||
    typeof txHash !== "string" ||
    !txHash ||
    typeof raw.asset !== "string" ||
    !raw.asset ||
    cryptoAmount === null ||
    cryptoAmount <= 0 ||
    amountUsd === null ||
    amountUsd <= 0 ||
    rate === null ||
    rate <= 0 ||
    !Number.isSafeInteger(Math.round(amountUsd * rate))
  )
    throw new Error("Incomplete verified Breet trade");
  return {
    id,
    address,
    walletId,
    txHash,
    asset: raw.asset,
    cryptoAmount,
    amountUsd,
    rate,
    status: String(raw.status),
    senderAddress:
      typeof raw.sourceAddress === "string"
        ? raw.sourceAddress
        : typeof raw.senderAddress === "string"
          ? raw.senderAddress
          : null,
  };
}
