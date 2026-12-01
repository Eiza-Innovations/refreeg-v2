import { NextResponse } from "next/server";
import {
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
      include: { user: true },
    });

    if (!causeDetails || !causeDetails.user || causeDetails.deleted_at) {
      return NextResponse.json(
        { error: "Target campaign records not found" },
        { status: 404 },
      );
    }

    const creator = causeDetails.user;
    const bankAccountNumber = creator.accountNumber;
    const bankName = creator.bankName;

    if (!bankAccountNumber || !bankName) {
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

    const label = newBreetCheckoutLabel(verifiedDonorId, causeId);
    const startedAt = Date.now();
    let assetId: string | null;
    try {
      const assets = await fetchBreetDepositAssets();
      assetId = resolveBreetDepositAssetId(assets, "USDT", "Solana");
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
    if (!assetId) {
      return NextResponse.json(
        { error: "USDT on Solana is temporarily unavailable." },
        { status: 503 },
      );
    }
    const checkoutResponse = (address: string) =>
      NextResponse.json(
        {
          success: true,
          source: "LIVE_BREET_GATEWAY",
          address,
          checkoutToken: signBreetCheckout(
            { causeId, donorId: sessionUserId || null, address, startedAt },
            signingSecret,
          ),
        },
        { headers: { "Cache-Control": "no-store" } },
      );

    try {
      const wallet = await generateBreetWalletAddress({
        assetId,
        label,
        bankId,
        accountNumber: bankAccountNumber,
        narration: NARRATION,
      });
      return checkoutResponse(wallet.address);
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
          return checkoutResponse(existing.address);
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
