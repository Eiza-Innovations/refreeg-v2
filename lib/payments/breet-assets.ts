import { safeFetch } from "@/lib/api/http-client";
import {
  BREET_BASE_URL,
  BREET_CATALOG_TTL_MS,
  getBreetEnv,
  getBreetHeaders,
} from "./breet-config";
import type { BreetDepositAsset } from "@/types/breet-provider-types";

let assetCache: {
  assets: BreetDepositAsset[];
  fetchedAt: number;
  environment: string;
} | null = null;

export async function fetchBreetDepositAssets(): Promise<BreetDepositAsset[]> {
  const environment = getBreetEnv();

  if (
    assetCache &&
    assetCache.environment === environment &&
    Date.now() - assetCache.fetchedAt < BREET_CATALOG_TTL_MS
  ) {
    return assetCache.assets;
  }

  const headers = getBreetHeaders();

  if (!headers) {
    throw new Error("Breet API credentials are not configured");
  }

  const res = await safeFetch(`${BREET_BASE_URL}/trades/assets`, {
    headers,
    timeoutMs: 6000,
  });

  if (!res.ok) {
    console.error("[Breet] Asset list request failed", {
      status: res.status,
      environment,
      cloudflareRay: res.headers.get("cf-ray"),
    });

    throw new Error(`Breet assets request failed (${res.status})`);
  }

  const payload = await res.json();

  if (payload?.success === false || !Array.isArray(payload?.data)) {
    throw new Error("Unexpected Breet asset response format");
  }

  const assets: BreetDepositAsset[] = payload.data
    .filter(
      (asset: any) =>
        asset?.id != null &&
        String(asset.id).trim() !== "" &&
        typeof asset?.symbol === "string" &&
        asset.symbol.trim() !== "" &&
        typeof asset?.network === "string" &&
        asset.network.trim() !== "",
    )
    .map((asset: any) => ({
      id: String(asset.id),
      identifier: String(asset.identifier ?? ""),
      symbol: asset.symbol.trim(),
      network: asset.network.trim(),
    }));

  if (assets.length === 0) {
    throw new Error("Breet returned no valid deposit assets");
  }

  assetCache = {
    assets,
    fetchedAt: Date.now(),
    environment,
  };

  return assets;
}

export function resolveBreetDepositAssetId(
  assets: BreetDepositAsset[],
  symbol: string,
  network: string,
): string | null {
  const wantedSymbol = symbol.trim().toLowerCase();
  const wantedNetwork = network.trim().toLowerCase();

  const match = assets.find(
    (asset) =>
      asset.symbol.trim().toLowerCase() === wantedSymbol &&
      asset.network.trim().toLowerCase() === wantedNetwork,
  );

  return match?.id || null;
}
