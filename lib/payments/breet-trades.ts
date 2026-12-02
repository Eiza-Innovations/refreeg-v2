import { safeFetch } from "@/lib/api/http-client";
import { BREET_BASE_URL, getBreetHeaders } from "./breet-config";
import type {
  BreetTradeLookup,
  ParsedBreetLabel,
} from "@/types/breet-provider-types";

export async function fetchBreetTransaction(
  tradeId: string,
): Promise<BreetTradeLookup> {
  const headers = getBreetHeaders();

  if (!headers || !tradeId) {
    return "unavailable";
  }

  try {
    const res = await safeFetch(
      `${BREET_BASE_URL}/trades/transactions/${encodeURIComponent(tradeId)}`,
      {
        headers,
        timeoutMs: 5000,
      },
    );

    if (res.ok) return "found";

    if (res.status === 404 || res.status === 400) {
      return "not-found";
    }

    return "unavailable";
  } catch {
    return "unavailable";
  }
}

export function breetAssetNetwork(asset: string): string {
  if (/TRC20|TRON/i.test(asset)) return "TRON Mainnet";
  if (/ERC20|ETH/i.test(asset)) return "Ethereum Mainnet";

  return "Solana Mainnet";
}

export function parseBreetLabel(
  label: string | undefined | null,
): ParsedBreetLabel {
  const parts = String(label || "").split("_");

  if (parts.length < 2) {
    return {
      donorId: null,
      causeId: null,
    };
  }

  const donorPart = parts[parts.length - 2];

  return {
    donorId: donorPart === "guest" ? null : donorPart || null,
    causeId: parts[parts.length - 1] || null,
  };
}

export async function fetchBreetTradesPage(
  page: number,
  limit = 100,
): Promise<Record<string, any>[]> {
  const headers = getBreetHeaders();

  if (!headers) {
    throw new Error("Breet API credentials are not configured");
  }

  const res = await safeFetch(
    `${BREET_BASE_URL}/trades/transactions?page=${encodeURIComponent(String(page))}&limit=${encodeURIComponent(String(limit))}`,
    {
      headers,
      timeoutMs: 10000,
    },
  );

  if (!res.ok) {
    throw new Error(`Breet trades list request failed (${res.status})`);
  }

  const payload = await res.json();

  const rows =
    payload?.data?.data ?? payload?.data ?? payload?.transactions ?? [];

  return Array.isArray(rows) ? rows : [];
}
