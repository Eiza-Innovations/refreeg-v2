import { safeFetch } from "@/lib/api/http-client";
import {
  BREET_BASE_URL,
  BREET_CATALOG_TTL_MS,
  getBreetEnv,
  getBreetHeaders,
} from "./breet-config";
import type {
  BreetBank,
  BreetBankValidation,
} from "@/types/breet-provider-types";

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
    Date.now() - bankCache.fetchedAt < BREET_CATALOG_TTL_MS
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
