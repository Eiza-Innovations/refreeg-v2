import "server-only";
import { safeFetch } from "@/lib/api/http-client";
import {
  fetchBreetDepositAssets,
  getBreetHeaders,
  resolveBreetDepositAssetId,
} from "@/lib/payments/breet";

export {
  breetEnvironment,
  normalizeVerifiedTrade,
  numberOrNull,
} from "./breet-verification";
export { processBreetTrade } from "./breet-deposits";
export {
  assertBreetWithdrawalIdentity,
  processBreetSettlement,
} from "./breet-settlements";

export async function listCompletedBreetTrades(
  page: number,
): Promise<string[]> {
  const headers = getBreetHeaders();
  if (!headers) throw new Error("Breet credentials missing");
  const assets = await fetchBreetDepositAssets();
  const assetId = resolveBreetDepositAssetId(assets, "USDT", "Solana");
  if (!assetId) throw new Error("USDT Solana asset unavailable");
  const params = new URLSearchParams({
    page: String(page),
    size: "50",
    status: "completed",
    assetId,
  });
  const response = await safeFetch(
    `${process.env.BREET_BASE_URL || "https://api.breet.io/v1"}/trades/transactions?${params}`,
    { headers, timeoutMs: 8000 },
  );
  if (!response.ok)
    throw new Error(`Breet transaction listing failed (${response.status})`);
  const payload = await response.json();
  if (!payload?.success || !Array.isArray(payload.data))
    throw new Error("Invalid Breet transaction listing");
  return payload.data
    .filter(
      (row: any) =>
        row?.status === "completed" && typeof row.id === "string" && row.id,
    )
    .map((row: any) => row.id);
}
