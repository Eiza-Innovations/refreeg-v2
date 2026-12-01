import { NextRequest } from "next/server";
import { apiSuccess, apiError, handleCorsPreflight } from "@/lib/api/response";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import { prisma } from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";
import { parseCryptoAmount } from "@/lib/payments/breet-estimate";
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
  getBreetEnv,
  getBreetHeaders,
  resolveBreetBankId,
  resolveBreetDepositAssetId,
  updateBreetWalletBank,
  validateBreetBankAccount,
} from "@/lib/payments/breet";

export async function OPTIONS() {
  return handleCorsPreflight();
}

const NARRATION = "Refreeg Solana Checkout";

export async function POST(request: NextRequest) {
  try {
    let authUser:
      { id: string; email: string; fullName: string | null } | undefined;
    if (request.headers.get("authorization")) {
      const authResult = await authenticateMobileRequest(request);
      if (authResult.errorResponse) return authResult.errorResponse;
      authUser = authResult.user;
    }

    const verifiedDonorId = authUser?.id || "mobile_guest";
    const rateLimited = enforceRateLimit(request, {
      namespace: "mobile_crypto_address",
      limit: 10,
      windowMs: 60_000,
      ...(authUser ? { identifier: verifiedDonorId } : {}),
    });
    if (rateLimited) return rateLimited;

    const body = await request.json();
    const { causeId } = body;
    const rawAmount = body.amount ?? body.amountCrypto;
    const expectedAmount = parseCryptoAmount(rawAmount);
    if (expectedAmount === null) {
      return apiError("Enter at least 15 USDT.", 400);
    }

    const signingSecret = process.env.AUTH_SECRET;
    if (!signingSecret) {
      return apiError("Crypto checkout is temporarily unavailable", 503);
    }

    if (!causeId) {
      return apiError("Missing causeId parameter", 400);
    }

    if (typeof causeId !== "string" || !isUuid(causeId)) {
      return apiError("Invalid causeId format", 400);
    }

    const cause = await prisma.cause.findUnique({
      where: { id: causeId },
      include: {
        user: {
          select: {
            id: true,
            accountNumber: true,
            bankName: true,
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
      return apiError("Target campaign records not found", 404);
    }

    const creator = cause.user;
    const bankAccountNumber = creator.accountNumber;
    const bankName = creator.bankName;
    if (
      !bankAccountNumber ||
      !/^\d{10}$/.test(bankAccountNumber) ||
      !bankName
    ) {
      return apiError(
        "This campaign creator has not configured their bank profile settlement details yet.",
        422,
      );
    }

    const headers = getBreetHeaders();
    if (!headers) {
      console.error("❌ Breet API credentials are not configured");
      return apiError("Crypto checkout is not configured", 503);
    }

    let banks: Awaited<ReturnType<typeof fetchBreetBanks>>;
    try {
      banks = await fetchBreetBanks();
      if (!banks.length) throw new Error("Empty settlement bank list");
    } catch (err: any) {
      console.error("[Breet] Settlement bank list unavailable:", err?.message);
      return apiError(
        "Crypto settlement services are temporarily unavailable.",
        503,
      );
    }

    const bankId = resolveBreetBankId(bankName, banks);
    if (!bankId) {
      console.error(
        `💥 No Breet bank match for "${bankName}" (creator ${creator.id})`,
      );
      return apiError(
        "This campaign's settlement bank is not supported yet. Please ask the organizer to update their bank details.",
        422,
      );
    }

    const environment = getBreetEnv();
    if (
      !["production", "sandbox"].includes(environment) ||
      (environment === "sandbox" && process.env.BREET_ALLOW_SANDBOX !== "true")
    ) {
      return apiError("Crypto environment is not configured", 503);
    }

    const validation = await validateBreetBankAccount(
      bankId,
      bankAccountNumber,
    );
    if (validation.status !== "valid") {
      return apiError(
        "Unable to verify the organizer's settlement account.",
        validation.status === "invalid" ? 422 : 503,
      );
    }
    const returnedBankId = resolveBreetBankId(validation.bankName || "", banks);
    if (returnedBankId !== bankId) {
      return apiError("Unable to verify the organizer's settlement bank.", 422);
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
      return apiError("Crypto checkout is temporarily unavailable.", 503);
    }
    if (!assetId || !assetIdentifier) {
      return apiError("USDT on Solana is temporarily unavailable.", 503);
    }

    let quote: Awaited<ReturnType<typeof getBreetQuote>>;
    try {
      quote = await getBreetQuote(expectedAmount);
    } catch {
      return apiError("Conversion estimate temporarily unavailable.", 503);
    }

    const label = newBreetCheckoutLabel(verifiedDonorId, causeId);
    const startedAt = Date.now();

    const intent = await prisma.cryptoPaymentIntent.create({
      data: {
        environment,
        causeId,
        donorId: authUser?.id || null,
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

    const buildSuccessResponse = async (wallet: {
      id: string;
      address: string;
    }) => {
      if (!wallet.id || !wallet.address) {
        throw new Error("Incomplete Breet wallet response");
      }
      await enableBreetWalletAutoSettlement(wallet.id);
      await prisma.cryptoPaymentIntent.update({
        where: { id: intent.id },
        data: {
          walletId: wallet.id,
          address: wallet.address,
        },
      });
      await prisma.cryptoPaymentIntent.updateMany({
        where: { id: intent.id, status: "preparing" },
        data: { status: "awaiting_payment" },
      });

      const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(wallet.address)}`;

      return apiSuccess({
        source:
          environment === "sandbox"
            ? "SANDBOX_BREET_GATEWAY"
            : "LIVE_BREET_GATEWAY",
        asset: "USDT",
        network: "Solana (SPL)",
        address: wallet.address,
        qrCodeUrl,
        campaignTitle: cause.title,
        intentId: intent.id,
        quote,
        checkoutToken: signBreetCheckout(
          {
            causeId,
            donorId: authUser?.id || null,
            address: wallet.address,
            startedAt,
            intentId: intent.id,
            environment,
          },
          signingSecret,
        ),
      });
    };

    try {
      const wallet = await generateBreetWalletAddress({
        assetId,
        label,
        bankId,
        accountNumber: bankAccountNumber,
        narration: NARRATION,
      });
      return await buildSuccessResponse(wallet);
    } catch (genError: any) {
      if (genError?.breetStatus === 400) {
        const existing = await findBreetWalletByLabel(label);
        if (existing) {
          try {
            await updateBreetWalletBank(existing.id, bankId, bankAccountNumber);
          } catch {
            console.error("[Breet] Existing wallet settlement update failed");
            return apiError(
              "Crypto settlement services are temporarily unavailable.",
              503,
            );
          }
          return await buildSuccessResponse(existing);
        }
      }

      console.error("💥 Breet address generation failed:", genError?.message);
      return apiError(
        "Crypto checkout could not be prepared. Please try again shortly.",
        502,
      );
    }
  } catch (error: any) {
    console.error("Mobile Crypto Address Error:", error);
    return apiError("Failed to generate crypto address", 500);
  }
}
