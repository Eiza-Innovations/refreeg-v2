import { NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { prisma } from "@/lib/prisma";
import { createCryptoDonation } from "@/actions/donations/crypto-actions";
import { syncMilestoneRequirements } from "@/lib/causes/proof-milestones";
import {
  breetAssetNetwork,
  fetchBreetTransaction,
  parseBreetLabel,
} from "@/lib/payments/breet";
import { getClientIp } from "@/lib/api/client-ip";
import { isUuid } from "@/lib/uuid";
import { verifyBreetCheckout } from "@/lib/payments/breet-checkout";

export const dynamic = "force-dynamic";

const BREET_IPS = [
  "46.101.201.155",
  "46.101.225.109",
  "46.101.225.97",
  "46.101.225.251",
  "159.89.20.62",
];

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const causeId = searchParams.get("causeId");
    const token = req.headers?.get("x-breet-checkout") || "";
    if (!searchParams.get("checkStatus") || !causeId || !isUuid(causeId)) {
      return NextResponse.json(
        { error: "Invalid checkout criteria" },
        { status: 400 },
      );
    }
    const checkout = verifyBreetCheckout(token, process.env.AUTH_SECRET || "");
    if (!checkout || checkout.causeId !== causeId) {
      return NextResponse.json(
        { error: "Invalid or expired checkout" },
        { status: 403 },
      );
    }
    const recentRecord = await prisma.crypto_donations.findFirst({
      where: {
        cause_id: checkout.causeId,
        user_id: checkout.donorId,
        recipient_address: checkout.address,
        status: "completed",
        network: "Solana Mainnet",
        currency: "USDT",
        created_at: { gte: new Date(checkout.startedAt) },
      },
      select: { id: true },
    });
    return NextResponse.json(
      { hasNewDonation: Boolean(recentRecord) },
      {
        headers: { "Cache-Control": "no-store, max-age=0, must-revalidate" },
      },
    );
  } catch (err: any) {
    console.error("Breet webhook status check error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
    const clientIp = getClientIp(req.headers);

    if (
      process.env.NODE_ENV === "production" &&
      (!clientIp || !BREET_IPS.includes(clientIp))
    ) {
      console.warn(
        `🛑 Blocked unauthorized webhook origin attempt from IP: ${clientIp}`,
      );
      return NextResponse.json(
        { error: "Forbidden origin network" },
        { status: 403 },
      );
    }

    const incomingSecret = req.headers.get("x-webhook-secret") || "";
    const expectedSecret = process.env.BREET_WEBHOOK_SECRET || "";

    if (expectedSecret) {
      const providedBuf = Buffer.from(incomingSecret, "utf8");
      const expectedBuf = Buffer.from(expectedSecret, "utf8");
      if (
        !incomingSecret ||
        providedBuf.length !== expectedBuf.length ||
        !timingSafeEqual(providedBuf, expectedBuf)
      ) {
        console.warn("❌ Webhook verification secret mismatch.");
        return NextResponse.json(
          { error: "Invalid signature key" },
          { status: 401 },
        );
      }
    } else if (process.env.NODE_ENV === "production") {
      console.error(
        "❌ BREET_WEBHOOK_SECRET is not configured; rejecting webhook",
      );
      return NextResponse.json(
        { error: "Webhook not configured" },
        { status: 503 },
      );
    } else {
      console.warn(
        "⚠️ BREET_WEBHOOK_SECRET not set; accepting webhook outside production",
      );
    }

    const payload = await req.json();

    if (!payload || !payload.event) {
      return NextResponse.json(
        { error: "Malformed payload container" },
        { status: 400 },
      );
    }

    if (payload.event !== "trade.completed" || payload.status !== "completed") {
      return NextResponse.json({
        success: true,
        message: "Acknowledged and ignoring non-terminal event sequence state",
      });
    }

    const uniqueBreetEventId = payload.id ? String(payload.id) : null;

    const existingTx = await prisma.crypto_donations.findFirst({
      where: {
        OR: [
          { tx_signature: payload.txHash },
          ...(uniqueBreetEventId ? [{ tx_hash: uniqueBreetEventId }] : []),
        ],
      },
    });

    if (existingTx) {
      console.log(
        `🛑 Event ${payload.txHash || uniqueBreetEventId} already accounted for. Exiting cleanly.`,
      );
      return NextResponse.json({ success: true, message: "Already processed" });
    }

    const labelDescription: string = payload.destinationDescription || "";
    const { donorId, causeId } = parseBreetLabel(labelDescription);

    const finalAmountNaira = Math.round(
      Number(payload.amountInUSD || 0) * Number(payload.rate || 0),
    );
    const cryptoReceived = Number(payload.cryptoAmount || 0);
    const verifiedNetwork = breetAssetNetwork(payload.asset);

    if (causeId) {
      const causeExists = await prisma.cause.findUnique({
        where: { id: causeId },
        select: { id: true },
      });
      if (!causeExists) {
        console.error(
          `💥 Label "${labelDescription}" resolved to unknown cause ${causeId}; skipping record`,
        );
        return NextResponse.json({
          success: true,
          message: "Unattributable trade acknowledged",
        });
      }
    } else {
      console.error(
        `💥 Trade ${uniqueBreetEventId} has no parsable label ("${labelDescription}"); skipping record`,
      );
      return NextResponse.json({
        success: true,
        message: "Unattributable trade acknowledged",
      });
    }

    const breetTrade = await fetchBreetTransaction(String(payload.id || ""));
    if (breetTrade === "not-found") {
      console.error(
        `💥 Breet has no trade ${payload.id}; ignoring unverifiable webhook`,
      );
      return NextResponse.json({
        success: true,
        message: "Unverifiable trade acknowledged",
      });
    }
    if (breetTrade === "unavailable") {
      console.warn(
        `⚠️ Could not verify trade ${payload.id} with Breet API; proceeding on verified IP+secret`,
      );
    }

    const result = await createCryptoDonation({
      cause_id: causeId,
      user_id: donorId,
      amount_in_naira: finalAmountNaira,
      amount_in_crypto: cryptoReceived,
      status: "completed",
      tx_hash: uniqueBreetEventId || payload.txHash,
      tx_signature: payload.txHash,

      donor_wallet_address:
        payload.senderAddress ||
        payload.sourceAddress ||
        "External Exchange Node",
      recipient_address: payload.destinationAddress || "Breet Liquidity Node",
      network: verifiedNetwork,
      currency: "USDT",
    });

    Promise.resolve().then(async () => {
      try {
        await syncMilestoneRequirements(causeId);
      } catch (bgError) {
        console.error("[Webhook Background] Failed:", bgError);
      }
    });

    return NextResponse.json({
      success: true,
      message: "Database tracking synchronized.",
      donation_id: result.id,
    });
  } catch (error: any) {
    console.error("💥 WEBHOOK PIPELINE CRASH:", error.message);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 },
    );
  }
}
