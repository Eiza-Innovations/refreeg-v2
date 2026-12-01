import { safeFetch } from "@/lib/api/http-client";

const BREET_BASE_URL = process.env.BREET_BASE_URL || "https://api.breet.io/v1";

const BANK_LIST_TTL_MS = 60 * 60 * 1000;

export function getBreetEnv(): string {
  return (
    process.env.BREET_ENV || process.env.NEXT_PUBLIC_BREET_ENV || "production"
  );
}

export function isBreetConfigured(): boolean {
  return Boolean(process.env.BREET_APP_ID && process.env.BREET_APP_SECRET);
}

export function getBreetHeaders(): Record<string, string> | null {
  const appId = process.env.BREET_APP_ID;
  const appSecret = process.env.BREET_APP_SECRET;

  if (!appId || !appSecret) return null;

  return {
    "x-app-id": appId,
    "x-app-secret": appSecret,
    "X-Breet-Env": getBreetEnv(),
    "Content-Type": "application/json",
  };
}

export interface BreetBank {
  id: string;
  name: string;
}

export function normalizeBankName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

const BANK_ALIASES: Record<string, string> = {
  gtbank: "guarantytrustbank",
  gtb: "guarantytrustbank",

  uba: "unitedbankforafrica",

  fcmb: "firstcitymonumentbank",

  firstbank: "firstbankofnigeria",

  opay: "opaypaycom",
  paycom: "opaypaycom",
  opaydigitalserviceslimited: "opaypaycom",
  opaydigitalserviceslimitedopay: "opaypaycom",

  kuda: "kudabank",
};

export function resolveBreetBankId(
  bankName: string,
  banks: BreetBank[],
): string | null {
  const saved = normalizeBankName(bankName || "");

  if (!saved || banks.length === 0) return null;

  const target = BANK_ALIASES[saved] ?? saved;

  const matches = banks.filter((bank) => {
    const normalized = normalizeBankName(bank.name);
    const candidate = BANK_ALIASES[normalized] ?? normalized;

    return candidate === target && Boolean(bank.id);
  });

  return matches.length === 1 ? String(matches[0].id) : null;
}

let bankCache: {
  banks: BreetBank[];
  fetchedAt: number;
  environment: string;
} | null = null;

export async function fetchBreetBanks(): Promise<BreetBank[]> {
  const environment = getBreetEnv();

  if (
    bankCache &&
    bankCache.environment === environment &&
    Date.now() - bankCache.fetchedAt < BANK_LIST_TTL_MS
  ) {
    return bankCache.banks;
  }

  const headers = getBreetHeaders();

  if (!headers) {
    throw new Error("Breet API credentials are not configured");
  }

  const res = await safeFetch(`${BREET_BASE_URL}/payments/banks?currency=ngn`, {
    headers,
    timeoutMs: 10000,
  });

  if (!res.ok) {
    console.error("[Breet] Bank list request failed", {
      status: res.status,
      environment,
      contentType: res.headers.get("content-type"),
      cloudflareRay: res.headers.get("cf-ray"),
    });

    throw new Error(`Breet bank list request failed (${res.status})`);
  }

  const payload = await res.json();

  if (payload?.success === false || !Array.isArray(payload?.data)) {
    console.error("[Breet] Unexpected bank response structure", {
      responseKeys: Object.keys(payload ?? {}),
      dataType: typeof payload?.data,
      environment,
    });

    throw new Error("Unexpected Breet bank response format");
  }

  const banks: BreetBank[] = payload.data
    .filter(
      (bank: any) =>
        bank?.id != null &&
        String(bank.id).trim() !== "" &&
        typeof bank?.name === "string" &&
        bank.name.trim() !== "",
    )
    .map((bank: any) => ({
      id: String(bank.id),
      name: bank.name.trim(),
    }));

  if (banks.length === 0) {
    console.error("[Breet] No valid settlement banks returned", {
      environment,
    });

    throw new Error("Breet returned no valid settlement banks");
  }

  bankCache = {
    banks,
    fetchedAt: Date.now(),
    environment,
  };

  console.info("[Breet] Settlement banks loaded", {
    count: banks.length,
    environment,
  });

  return banks;
}

export interface BreetWallet {
  id: string;
  address: string;
  label: string;
}

export async function findBreetWalletByLabel(
  label: string,
): Promise<BreetWallet | null> {
  const headers = getBreetHeaders();

  if (!headers) {
    throw new Error("Breet API credentials are not configured");
  }

  const size = 100;

  for (let page = 1; page <= 20; page++) {
    const res = await safeFetch(
      `${BREET_BASE_URL}/trades/wallets?page=${page}&size=${size}`,
      {
        headers,
        timeoutMs: 6000,
      },
    );

    if (!res.ok) {
      throw new Error(`Breet wallet lookup failed (${res.status})`);
    }

    const payload = await res.json();

    if (!Array.isArray(payload?.data)) {
      throw new Error("Unexpected Breet wallet response format");
    }

    const wallets: any[] = payload.data;

    const match = wallets.find(
      (wallet) => wallet?.label === label && wallet?.id && wallet?.address,
    );

    if (match) {
      return {
        id: String(match.id),
        address: String(match.address),
        label,
      };
    }

    const pages = Number(payload?.meta?.pages || 1);

    if (page >= pages || wallets.length === 0) {
      return null;
    }
  }

  return null;
}

export async function updateBreetWalletBank(
  walletId: string,
  bankId: string,
  accountNumber: string,
): Promise<void> {
  const headers = getBreetHeaders();

  if (!headers) {
    throw new Error("Breet API credentials are not configured");
  }

  const res = await safeFetch(
    `${BREET_BASE_URL}/trades/wallets/${encodeURIComponent(walletId)}/bank`,
    {
      method: "PUT",
      headers,
      timeoutMs: 6000,
      body: JSON.stringify({
        id: bankId,
        accountNumber: String(accountNumber),
        autoSettlement: true,
      }),
    },
  );

  if (!res.ok) {
    throw new Error(`Breet wallet bank update failed (${res.status})`);
  }
}

/** Explicitly enable per-address payout routing before returning a checkout. */
export async function enableBreetWalletAutoSettlement(
  walletId: string,
): Promise<void> {
  const headers = getBreetHeaders();
  if (!headers || !walletId)
    throw new Error("Breet wallet configuration missing");
  const res = await safeFetch(
    `${BREET_BASE_URL}/trades/wallets/${encodeURIComponent(walletId)}/auto-settlement`,
    {
      method: "PUT",
      headers,
      timeoutMs: 8000,
      body: JSON.stringify({ autoSettlement: true }),
    },
  );
  const payload = await res.json().catch(() => null);
  if (
    !res.ok ||
    payload?.success !== true ||
    payload?.data?.walletId !== walletId ||
    payload?.data?.autoSettlement !== true
  ) {
    throw new Error("Breet per-address auto-settlement could not be enabled");
  }
}

export async function generateBreetWalletAddress(params: {
  assetId: string;
  label: string;
  bankId: string;
  accountNumber: string;
  narration: string;
}): Promise<{ id: string; address: string }> {
  const headers = getBreetHeaders();

  if (!headers) {
    throw new Error("Breet API credentials are not configured");
  }

  const requestBody = {
    label: params.label,
    bankId: params.bankId,
    accountNumber: String(params.accountNumber),
    narration: params.narration.slice(0, 32),
    autoSettlement: true,
  };

  const res = await safeFetch(
    `${BREET_BASE_URL}/trades/sell/assets/${encodeURIComponent(params.assetId)}/generate-address`,
    {
      method: "POST",
      headers,
      timeoutMs: 8000,
      body: JSON.stringify(requestBody),
    },
  );

  const payload = await res.json().catch(() => null);

  if (res.ok && payload?.success && payload?.data?.address) {
    return {
      id: String(payload.data.id ?? ""),
      address: String(payload.data.address),
    };
  }

  const sensitiveValues = [
    params.accountNumber,
    params.label,
    process.env.BREET_APP_ID,
    process.env.BREET_APP_SECRET,
  ];

  let validationDetails =
    JSON.stringify(
      payload?.errors ??
        payload?.details ??
        payload?.data ??
        payload?.message ??
        null,
    ) ?? "";

  for (const value of sensitiveValues) {
    if (value) {
      validationDetails = validationDetails.split(value).join("[REDACTED]");
    }
  }

  let errorMessage =
    typeof payload?.message === "string"
      ? payload.message
      : `Breet address generation failed (${res.status})`;

  for (const value of sensitiveValues) {
    if (value) {
      errorMessage = errorMessage.split(value).join("[REDACTED]");
    }
  }

  console.error("[Breet] Address generation rejected:", {
    status: res.status,
    environment: getBreetEnv(),
    assetId: params.assetId,
    bankId: params.bankId,
    labelLength: params.label.length,
    accountNumberLength: String(params.accountNumber).length,
    narrationLength: requestBody.narration.length,
    autoSettlement: requestBody.autoSettlement,
    validationDetails: validationDetails.slice(0, 1500),
    cloudflareRay: res.headers.get("cf-ray"),
  });

  const err = Object.assign(new Error(errorMessage), {
    breetStatus: res.status,
  });

  throw err;
}

export interface BreetDepositAsset {
  id: string;
  identifier: string;
  symbol: string;
  network: string;
}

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
    Date.now() - assetCache.fetchedAt < BANK_LIST_TTL_MS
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

export type BreetTradeLookup = "found" | "not-found" | "unavailable";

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

export interface ParsedBreetLabel {
  donorId: string | null;
  causeId: string | null;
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

export type BreetBankValidation =
  | {
      status: "valid";
      accountName: string;
      bankName: string;
    }
  | {
      status: "invalid";
      message: string;
    }
  | {
      status: "unavailable";
    };

export async function validateBreetBankAccount(
  bankId: string,
  accountNumber: string,
): Promise<BreetBankValidation> {
  const headers = getBreetHeaders();

  if (!headers) {
    return { status: "unavailable" };
  }

  try {
    const res = await safeFetch(`${BREET_BASE_URL}/payments/banks/validate`, {
      method: "POST",
      headers,
      timeoutMs: 6000,
      body: JSON.stringify({
        id: bankId,
        accountNumber: String(accountNumber),
        currency: "ngn",
      }),
    });

    const payload = await res.json().catch(() => null);

    if (res.ok && payload?.success && payload?.data?.accountName) {
      return {
        status: "valid",
        accountName: String(payload.data.accountName),
        bankName: String(payload.data.bankName || ""),
      };
    }

    if (
      payload &&
      payload.success === false &&
      res.status < 500 &&
      res.status !== 401 &&
      res.status !== 403 &&
      res.status !== 429
    ) {
      return {
        status: "invalid",
        message: String(
          payload.message || "Bank account could not be verified",
        ),
      };
    }

    return { status: "unavailable" };
  } catch {
    return { status: "unavailable" };
  }
}
