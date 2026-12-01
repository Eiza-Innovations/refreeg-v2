import "server-only";

import { safeFetch } from "@/lib/api/http-client";

import {
  getBreetHeaders,
  fetchBreetDepositAssets,
  resolveBreetDepositAssetId,
} from "@/lib/payments/breet";

import {
  breetEnvironment,
  numberOrNull,
} from "@/lib/payments/breet-processing";

import { estimateCryptoDonation } from "@/lib/payments/breet-estimate";

/**
 * Breet may return a numeric platform fee or an array
 * of fee tiers.
 *
 * When all configured tiers have the same rate, that
 * rate applies regardless of the transaction bracket.
 */
export function resolveBreetPlatformFee(configuration: unknown): number {
  if (!Array.isArray(configuration)) {
    const rate = numberOrNull(configuration);

    if (rate === null || rate >= 100) {
      throw new Error("Invalid Breet platform fee");
    }

    return rate;
  }

  if (configuration.length === 0) {
    throw new Error("Empty Breet platform fee configuration");
  }

  const rates = configuration.map((tier) => {
    if (!tier || typeof tier !== "object") {
      throw new Error("Invalid Breet platform fee tier");
    }

    const min = numberOrNull(tier.min);
    const max = numberOrNull(tier.max);
    const rate = numberOrNull(tier.rate);

    if (
      min === null ||
      max === null ||
      max < min ||
      rate === null ||
      rate >= 100
    ) {
      throw new Error("Invalid Breet platform fee tier");
    }

    return rate;
  });

  const uniqueRates = [...new Set(rates)];

  if (uniqueRates.length !== 1) {
    throw new Error(
      "Variable Breet fee tiers require verified tier selection rules",
    );
  }

  return uniqueRates[0];
}

export async function getBreetQuote(amount: number) {
  const environment = breetEnvironment();

  const headers = getBreetHeaders();

  if (!headers) {
    throw new Error("Breet credentials missing");
  }

  const base = process.env.BREET_BASE_URL || "https://api.breet.io/v1";

  const assets = await fetchBreetDepositAssets();

  const assetId = resolveBreetDepositAssetId(assets, "USDT", "Solana");

  if (!assetId) {
    throw new Error("USDT Solana unavailable");
  }

  const [rateResponse, accountResponse] = await Promise.all([
    safeFetch(
      `${base}/trades/sell/rate-calculator/${encodeURIComponent(assetId)}`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          amountInUSD: amount,
          currency: "ngn",
        }),
        timeoutMs: 8000,
        cache: "no-store",
      },
    ),

    safeFetch(`${base}/users/fetch-integration`, {
      headers,
      timeoutMs: 8000,
      cache: "no-store",
    }),
  ]);

  if (!rateResponse.ok) {
    throw new Error(
      `Breet rate calculator unavailable (${rateResponse.status})`,
    );
  }

  if (!accountResponse.ok) {
    throw new Error(
      `Breet account configuration unavailable (${accountResponse.status})`,
    );
  }

  const [ratePayload, accountPayload] = await Promise.all([
    rateResponse.json(),
    accountResponse.json(),
  ]);

  if (ratePayload?.success !== true || accountPayload?.success !== true) {
    throw new Error("Invalid Breet pricing response");
  }

  const account = accountPayload.data;

  if (!account || typeof account !== "object") {
    throw new Error("Invalid Breet account configuration");
  }

  // Use the provider's explicit NGN conversion rate.
  const rate = numberOrNull(ratePayload.data?.rate);

  if (rate === null || rate <= 0) {
    throw new Error("Invalid Breet conversion rate");
  }

  const providerPercent = resolveBreetPlatformFee(account.platformFeePercent);

  // Breet's dashboard remains the source of truth.
  // The environment variable mirrors that configuration
  // when the integration API does not return the markup.
  const markupPercent = numberOrNull(
    account.markupPercent ?? process.env.BREET_MARKUP_PERCENT,
  );

  if (markupPercent === null || markupPercent > 10) {
    throw new Error("Invalid Breet markup configuration");
  }

  const withdrawalFee = numberOrNull(account.withdrawalFee?.ngn);

  if (withdrawalFee === null) {
    throw new Error("Invalid Breet withdrawal fee");
  }

  const bearer = account.withdrawalFeeBearer;

  if (!["user", "business"].includes(bearer)) {
    throw new Error("Invalid Breet withdrawal fee bearer");
  }

  if (account.autoSettlement !== false) {
    throw new Error(
      "Business-wide settlement must be disabled for per-address checkout",
    );
  }

  const quote = estimateCryptoDonation(amount, rate, {
    markupPercent,
    providerPercent,
    withdrawalNgn: bearer === "user" ? withdrawalFee : 0,
  });

  return {
    ...quote,
    quotedAt: new Date().toISOString(),
    environment,
  };
}
