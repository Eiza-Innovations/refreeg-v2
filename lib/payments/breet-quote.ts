import "server-only";
import { safeFetch } from "@/lib/api/http-client";
import { getBreetHeaders } from "@/lib/payments/breet";
import { breetEnvironment } from "@/lib/payments/breet-processing";
import { estimateCryptoDonation } from "@/lib/payments/breet-estimate";

export async function getBreetQuote(amount: number) {
  breetEnvironment();
  const headers = getBreetHeaders();
  if (!headers) throw new Error("Breet credentials missing");
  const response = await safeFetch(
    `${process.env.BREET_BASE_URL || "https://api.breet.io/v1"}/trades/assets`,
    { headers, timeoutMs: 8000, cache: "no-store" },
  );
  if (!response.ok) throw new Error("Breet rates unavailable");
  const payload = await response.json();
  if (!payload?.success || !Array.isArray(payload.data))
    throw new Error("Invalid Breet asset response");
  const asset = payload.data.find(
    (row: any) =>
      row?.symbol === "USDT" && String(row.network).toLowerCase() === "solana",
  );
  const rate = Number(asset?.rate?.NGN);
  return {
    ...estimateCryptoDonation(amount, rate),
    quotedAt: new Date().toISOString(),
  };
}
