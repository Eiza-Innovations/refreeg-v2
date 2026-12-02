import { safeFetch } from "@/lib/api/http-client";
import { BREET_BASE_URL, getBreetEnv, getBreetHeaders } from "./breet-config";
import type { BreetWallet } from "@/types/breet-provider-types";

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
