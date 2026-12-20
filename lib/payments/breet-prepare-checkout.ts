import "server-only";

import {
  FOREIGN_PAYOUT_CHECKOUT_ERROR,
  isForeignPayoutCountry,
} from "@/lib/payments/payout-country";
import { breetReceiptEmailSchema } from "@/lib/schemas/breet-donation.schema";
import { prisma } from "@/lib/prisma";
import type { PrepareBreetCheckoutInput } from "@/types/breet-checkout-types";
import { breetEnvironment } from "./breet-verification";
import { getBreetQuote } from "@/lib/payments/breet-quote";
import {
  breetAccountFingerprint,
  newBreetCheckoutLabel,
  signBreetCheckout,
} from "@/lib/payments/breet-checkout";
import {
  enableBreetWalletAutoSettlement,
  fetchBreetBanks,
  fetchBreetDepositAssets,
  findBreetWalletByLabel,
  generateBreetWalletAddress,
  getBreetHeaders,
  resolveBreetBankId,
  resolveBreetDepositAssetId,
  updateBreetWalletBank,
  validateBreetBankAccount,
} from "@/lib/payments/breet";

const NARRATION = "Refreeg Solana Checkout";

export async function prepareBreetCheckout({
  causeId,
  donorId,
  guestLabel,
  guestReceiptEmail,
  expectedAmount,
  signingSecret,
}: PrepareBreetCheckoutInput) {
  const receiptEmail = breetReceiptEmailSchema.safeParse(
    donorId ? "" : (guestReceiptEmail ?? ""),
  );
  if (!receiptEmail.success) {
    return { error: "Enter a valid receipt email address.", status: 400 };
  }

  const cause = await prisma.cause.findUnique({
    where: { id: causeId },
    select: {
      title: true,
      deleted_at: true,
      status: true,
      paused: true,
      compliance_paused: true,
      user: {
        select: {
          id: true,
          accountNumber: true,
          bankName: true,
          payoutCountry: true,
        },
      },
    },
  });

  if (
    !cause ||
    !cause.user ||
    cause.deleted_at ||
    cause.status !== "approved" ||
    cause.paused ||
    cause.compliance_paused
  ) {
    return { error: "Target campaign records not found", status: 404 };
  }

  const creator = cause.user;
  if (isForeignPayoutCountry(creator.payoutCountry)) {
    return { error: FOREIGN_PAYOUT_CHECKOUT_ERROR, status: 422 };
  }
  const bankAccountNumber = creator.accountNumber;
  const bankName = creator.bankName;
  if (!bankAccountNumber || !/^\d{10}$/.test(bankAccountNumber) || !bankName) {
    return {
      error:
        "This campaign creator has not configured their bank profile settlement details yet.",
      status: 422,
    };
  }

  if (!getBreetHeaders()) {
    console.error("❌ Breet API credentials are not configured");
    return { error: "Crypto checkout is not configured", status: 503 };
  }

  let banks: Awaited<ReturnType<typeof fetchBreetBanks>>;
  try {
    banks = await fetchBreetBanks();
    if (!banks.length) throw new Error("Empty settlement bank list");
  } catch (err: any) {
    console.error("[Breet] Settlement bank list unavailable:", err?.message);
    return {
      error: "Crypto settlement services are temporarily unavailable.",
      status: 503,
    };
  }

  const bankId = resolveBreetBankId(bankName, banks);
  if (!bankId) {
    console.error(
      `💥 No Breet bank match for "${bankName}" (creator ${creator.id})`,
    );
    return {
      error:
        "This campaign's settlement bank is not supported yet. Please ask the organizer to update their bank details.",
      status: 422,
    };
  }

  let environment: ReturnType<typeof breetEnvironment>;
  try {
    environment = breetEnvironment();
  } catch {
    return { error: "Crypto environment is not configured", status: 503 };
  }

  const validation = await validateBreetBankAccount(bankId, bankAccountNumber);
  if (validation.status !== "valid") {
    return {
      error: "Unable to verify the organizer's settlement account.",
      status: validation.status === "invalid" ? 422 : 503,
    };
  }
  const returnedBankId = resolveBreetBankId(validation.bankName || "", banks);
  if (returnedBankId !== bankId) {
    return {
      error: "Unable to verify the organizer's settlement bank.",
      status: 422,
    };
  }

  let assetId: string | null;
  let assetIdentifier = "";
  try {
    const assets = await fetchBreetDepositAssets();
    assetId = resolveBreetDepositAssetId(assets, "USDT", "Solana");
    assetIdentifier =
      assets.find((asset) => asset.id === assetId)?.identifier || "";
  } catch (err: any) {
    console.error("[Breet] Deposit assets unavailable:", err?.message);
    return {
      error: "Crypto checkout is temporarily unavailable.",
      status: 503,
    };
  }
  if (!assetId || !assetIdentifier) {
    return { error: "USDT on Solana is temporarily unavailable.", status: 503 };
  }

  let quote: Awaited<ReturnType<typeof getBreetQuote>>;
  try {
    quote = await getBreetQuote(expectedAmount);
  } catch {
    return {
      error: "Conversion estimate temporarily unavailable.",
      status: 503,
    };
  }

  const label = newBreetCheckoutLabel(donorId || guestLabel, causeId);
  const startedAt = Date.now();

  const intent = await prisma.cryptoPaymentIntent.create({
    select: { id: true },
    data: {
      environment,
      causeId,
      donorId,
      guestReceiptEmail: receiptEmail.data || null,
      beneficiaryId: creator.id,
      bankId,
      accountLast4: bankAccountNumber.slice(-4),
      accountFingerprint: breetAccountFingerprint(
        environment,
        bankId,
        bankAccountNumber,
        signingSecret,
      ),
      assetId,
      assetIdentifier,
      expectedCryptoAmount: quote.total,
      requestedDonationAmount: expectedAmount,
      quotedRate: quote.rate,
      quotedAt: new Date(quote.quotedAt),
      label,
      expiresAt: new Date(startedAt + 24 * 60 * 60 * 1000),
    },
  });

  const activateCheckout = async (wallet: { id: string; address: string }) => {
    if (!wallet.id || !wallet.address) {
      throw new Error("Incomplete Breet wallet response");
    }
    await enableBreetWalletAutoSettlement(wallet.id);
    await prisma.$transaction([
      prisma.cryptoPaymentIntent.update({
        where: { id: intent.id },
        data: { walletId: wallet.id, address: wallet.address },
      }),
      prisma.cryptoPaymentIntent.updateMany({
        where: { id: intent.id, status: "preparing" },
        data: { status: "awaiting_payment" },
      }),
    ]);

    return {
      data: {
        source:
          environment === "sandbox"
            ? "SANDBOX_BREET_GATEWAY"
            : "LIVE_BREET_GATEWAY",
        address: wallet.address,
        campaignTitle: cause.title,
        intentId: intent.id,
        quote,
        checkoutToken: signBreetCheckout(
          {
            causeId,
            donorId,
            address: wallet.address,
            startedAt,
            intentId: intent.id,
            environment,
          },
          signingSecret,
        ),
      },
    };
  };

  try {
    const wallet = await generateBreetWalletAddress({
      assetId,
      label,
      bankId,
      accountNumber: bankAccountNumber,
      narration: NARRATION,
    });
    return await activateCheckout(wallet);
  } catch (genError: any) {
    if (genError?.breetStatus === 400) {
      const existing = await findBreetWalletByLabel(label);
      if (existing) {
        try {
          await updateBreetWalletBank(existing.id, bankId, bankAccountNumber);
        } catch {
          console.error("[Breet] Existing wallet settlement update failed");
          return {
            error: "Crypto settlement services are temporarily unavailable.",
            status: 503,
          };
        }
        return await activateCheckout(existing);
      }
    }

    console.error("💥 Breet address generation failed:", genError?.message);
    return {
      error: "Crypto checkout could not be prepared. Please try again shortly.",
      status: 502,
    };
  }
}
