import { parseCryptoAmount } from "@/lib/payments/breet-estimate";
import { getBreetQuote } from "@/lib/payments/breet-quote";
import { NextResponse } from "next/server";
import {
  breetAccountFingerprint,
  newBreetCheckoutLabel,
  signBreetCheckout,
} from "@/lib/payments/breet-checkout";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth/auth";
import {
  fetchBreetBanks,
  fetchBreetDepositAssets,
  findBreetWalletByLabel,
  generateBreetWalletAddress,
  getBreetHeaders,
  getBreetEnv,
  validateBreetBankAccount,
  resolveBreetBankId,
  resolveBreetDepositAssetId,
  updateBreetWalletBank,
} from "@/lib/payments/breet";

import { getClientIp } from "@/lib/api/client-ip";
import { checkRateLimit } from "@/lib/api/rate-limit";
import { isUuid } from "@/lib/uuid";

export const dynamic = "force-dynamic";

const NARRATION = "Refreeg Solana Checkout";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { causeId, donorId } = body;
    // Older clients may omit amount; new web checkout always sends it.
    const expectedAmount =
      body.amount === undefined ? null : parseCryptoAmount(body.amount);
    if (body.amount !== undefined && expectedAmount === null)
      return NextResponse.json(
        { error: "Enter at least 15 USDT." },
        { status: 400 },
      );
    const signingSecret = process.env.AUTH_SECRET;
    if (!signingSecret) {
      return NextResponse.json(
        { error: "Crypto checkout is temporarily unavailable" },
        { status: 503 },
      );
    }

    if (!causeId) {
      return NextResponse.json(
        { error: "Missing campaign causeId target parameter" },
        { status: 400 },
      );
    }

    if (typeof causeId !== "string" || !isUuid(causeId)) {
      return NextResponse.json({ error: "Invalid causeId" }, { status: 400 });
    }

    // Donor identity comes from the session only; a caller-supplied donorId
    // is never trusted. Signed-out checkouts are attributed to "guest".
    const session = await auth();
    const sessionUserId = session?.user?.id;
    if (donorId && donorId !== "guest" && donorId !== sessionUserId) {
      return NextResponse.json(
        { error: "Donor identity does not match the current session" },
        { status: 403 },
      );
    }
    const verifiedDonorId = sessionUserId || "guest";

    const ip = getClientIp(req.headers) || "unknown";
    const { limited, retryAfterSec } = checkRateLimit(req, {
      namespace: "breet_get_address",
      limit: 10,
      windowMs: 60_000,
      identifier: `${ip}:${verifiedDonorId}`,
    });
    if (limited) {
      return NextResponse.json(
        { error: "Too many requests" },
        { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
      );
    }

    const causeDetails = await prisma.cause.findUnique({
      where: { id: causeId },
      include: {
        user: {
          select: {
            id: true,
            accountNumber: true,
            bankName: true,
            accountName: true,
          },
        },
      },
    });

    if (
      !causeDetails ||
      !causeDetails.user ||
      causeDetails.deleted_at ||
      causeDetails.status !== "approved" ||
      causeDetails.paused ||
      causeDetails.compliance_paused
    ) {
      return NextResponse.json(
        { error: "Target campaign records not found" },
        { status: 404 },
      );
    }

    const creator = causeDetails.user;
    const bankAccountNumber = creator.accountNumber;
    const bankName = creator.bankName;

    if (
      !bankAccountNumber ||
      !/^\d{10}$/.test(bankAccountNumber) ||
      !bankName
    ) {
      return NextResponse.json(
        {
          error:
            "This campaign creator has not configured their bank profile settlement details yet.",
        },
        { status: 422 },
      );
    }

    const headers = getBreetHeaders();
    if (!headers) {
      console.error("❌ Breet API credentials are not configured");
      return NextResponse.json(
        { error: "Crypto checkout is not configured" },
        { status: 503 },
      );
    }

    // Breet routes the payout by ITS bank id (GET /payments/banks), so the
    // creator's saved bank name must resolve - guessing a code would send
    // the settlement to the wrong bank.
    let banks: Awaited<ReturnType<typeof fetchBreetBanks>>;
    try {
      banks = await fetchBreetBanks();
      if (!banks.length) throw new Error("Empty settlement bank list");
    } catch (error) {
      console.error(
        "[Breet] Settlement bank list unavailable",
        error instanceof Error ? error.message : "Unknown error",
      );
      return NextResponse.json(
        { error: "Crypto settlement services are temporarily unavailable." },
        { status: 503 },
      );
    }
    const bankId = resolveBreetBankId(bankName, banks);
    if (!bankId) {
      console.error(
        `💥 No Breet bank match for "${bankName}" (creator ${creator.id})`,
      );
      return NextResponse.json(
        {
          error:
            "This campaign's settlement bank is not supported yet. Please ask the organizer to update their bank details.",
        },
        { status: 422 },
      );
    }

    const environment = getBreetEnv();
    if (
      !["production", "sandbox"].includes(environment) ||
      (environment === "sandbox" && process.env.BREET_ALLOW_SANDBOX !== "true")
    ) {
      return NextResponse.json(
        { error: "Crypto environment is not configured" },
        { status: 503 },
      );
    }
    const validation = await validateBreetBankAccount(
      bankId,
      bankAccountNumber,
    );
    if (validation.status !== "valid") {
      return NextResponse.json(
        { error: "Unable to verify the organizer's settlement account." },
        { status: validation.status === "invalid" ? 422 : 503 },
      );
    }
    const normalizeName = (name: string) =>
      name.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (
      !creator.accountName ||
      normalizeName(creator.accountName) !==
        normalizeName(validation.accountName) ||
      resolveBreetBankId(validation.bankName, banks) !== bankId
    ) {
      return NextResponse.json(
        {
          error: "The organizer must verify their settlement account details.",
        },
        { status: 422 },
      );
    }
    const label = newBreetCheckoutLabel(verifiedDonorId, causeId);
    const startedAt = Date.now();
    let assetId: string | null;
    let assetIdentifier = "";
    try {
      const assets = await fetchBreetDepositAssets();
      assetId = resolveBreetDepositAssetId(assets, "USDT", "Solana");
      assetIdentifier =
        assets.find((asset) => asset.id === assetId)?.identifier || "";
    } catch (error) {
      console.error(
        "[Breet] Deposit assets unavailable",
        error instanceof Error ? error.message : "Unknown error",
      );
      return NextResponse.json(
        { error: "Crypto checkout is temporarily unavailable." },
        { status: 503 },
      );
    }
    if (!assetId || !assetIdentifier) {
      return NextResponse.json(
        { error: "USDT on Solana is temporarily unavailable." },
        { status: 503 },
      );
    }
    let quote: Awaited<ReturnType<typeof getBreetQuote>> | null = null;
    if (expectedAmount !== null) {
      try {
        quote = await getBreetQuote(expectedAmount);
      } catch {
        return NextResponse.json(
          { error: "Conversion estimate temporarily unavailable." },
          { status: 503 },
        );
      }
    }
    const intent = await prisma.cryptoPaymentIntent.create({
      data: {
        environment,
        causeId,
        donorId: sessionUserId || null,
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
        expectedCryptoAmount: expectedAmount,
        quotedRate: quote?.rate,
        quotedAt: quote ? new Date(quote.quotedAt) : undefined,
        label,
        expiresAt: new Date(startedAt + 24 * 60 * 60 * 1000),
      },
    });
    const checkoutResponse = async (wallet: {
      id: string;
      address: string;
    }) => {
      if (!wallet.id || !wallet.address)
        throw new Error("Incomplete Breet wallet response");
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
      return NextResponse.json(
        {
          success: true,
          source:
            environment === "sandbox"
              ? "SANDBOX_BREET_GATEWAY"
              : "LIVE_BREET_GATEWAY",
          address: wallet.address,
          quote,
          checkoutToken: signBreetCheckout(
            {
              causeId,
              donorId: sessionUserId || null,
              address: wallet.address,
              startedAt,
              intentId: intent.id,
              environment,
            },
            signingSecret,
          ),
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    };

    try {
      const wallet = await generateBreetWalletAddress({
        assetId,
        label,
        bankId,
        accountNumber: bankAccountNumber,
        narration: NARRATION,
      });
      return await checkoutResponse(wallet);
    } catch (genError: any) {
      // Recover only the exact checkout label and only after bank update succeeds.
      if (genError?.breetStatus === 400) {
        const existing = await findBreetWalletByLabel(label);
        if (existing) {
          try {
            await updateBreetWalletBank(existing.id, bankId, bankAccountNumber);
          } catch {
            console.error("[Breet] Existing wallet settlement update failed");
            return NextResponse.json(
              {
                error:
                  "Crypto settlement services are temporarily unavailable.",
              },
              { status: 503 },
            );
          }
          return await checkoutResponse(existing);
        }
      }
      console.error("💥 Breet address generation failed:", genError?.message);
      return NextResponse.json(
        {
          error:
            "Crypto checkout could not be prepared. Please try again shortly.",
        },
        { status: 502 },
      );
    }
  } catch (error: any) {
    console.error("Critical Exception:", error);
    return NextResponse.json(
      { error: "Crypto checkout could not be prepared" },
      { status: 500 },
    );
  }
}
