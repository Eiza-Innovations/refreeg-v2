import {
  compareCryptoAmount,
  CRYPTO_MINIMUM_USDT,
} from "@/lib/payments/breet-estimate";
import { NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { prisma } from "@/lib/prisma";
import { breetEnvironment } from "@/lib/payments/breet-processing";
import {
  enqueueBreetEvent,
  attemptBreetEvent,
  isBreetTrackedEvent,
} from "@/lib/payments/breet-inbox";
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
    const environment = breetEnvironment();
    if (checkout.environment && checkout.environment !== environment)
      return NextResponse.json(
        { error: "Invalid checkout environment" },
        { status: 403 },
      );
    const intent = await prisma.cryptoPaymentIntent.findUnique({
      where: {
        environment_address: { environment, address: checkout.address },
      },
    });
    if (checkout.intentId && intent?.id !== checkout.intentId)
      return NextResponse.json(
        { error: "Invalid checkout intent" },
        { status: 403 },
      );
    if (
      intent &&
      (intent.causeId !== checkout.causeId ||
        intent.donorId !== checkout.donorId)
    )
      return NextResponse.json({ error: "Invalid checkout" }, { status: 403 });
    if (intent) {
      const recorded = await prisma.breetDeposit.findFirst({
        where: {
          environment,
          intentId: intent.id,
          status: "completed",
          donationId: { not: null },
        },
        select: {
          tradeId: true,
          cryptoAmount: true,
          amountUsd: true,
          rate: true,
          feeUsd: true,
          flagFeeUsd: true,
          markupPercent: true,
        },
        orderBy: { updatedAt: "desc" },
      });
      const receipt = recorded
        ? {
            reference: recorded.tradeId,
            amount: String(recorded.cryptoAmount),
            amountUsd: String(recorded.amountUsd),
            rate: String(recorded.rate),
            feeUsd: recorded.feeUsd?.toString() ?? null,
            flagFeeUsd: recorded.flagFeeUsd?.toString() ?? null,
            markupPercent: recorded.markupPercent?.toString() ?? null,
            amountMatch: compareCryptoAmount(
              intent.expectedCryptoAmount == null
                ? null
                : Number(intent.expectedCryptoAmount),
              Number(recorded.cryptoAmount),
            ),
            belowMinimum: Number(recorded.cryptoAmount) < CRYPTO_MINIMUM_USDT,
          }
        : null;
      return NextResponse.json(
        {
          hasNewDonation: Boolean(recorded),
          paymentStatus: recorded ? "received" : intent.status,
          receipt,
        },
        {
          headers: { "Cache-Control": "no-store, max-age=0, must-revalidate" },
        },
      );
    }
    // Compatibility for in-flight checkouts issued before the migration.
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
      {
        hasNewDonation: Boolean(recentRecord),
        paymentStatus: recentRecord ? "received" : "awaiting_payment",
      },
      { headers: { "Cache-Control": "no-store, max-age=0, must-revalidate" } },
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

    if (!expectedSecret)
      return NextResponse.json(
        { error: "Webhook not configured" },
        { status: 503 },
      );
    const providedBuf = Buffer.from(incomingSecret, "utf8");
    const expectedBuf = Buffer.from(expectedSecret, "utf8");
    if (
      !incomingSecret ||
      providedBuf.length !== expectedBuf.length ||
      !timingSafeEqual(providedBuf, expectedBuf)
    )
      return NextResponse.json(
        { error: "Invalid webhook secret" },
        { status: 401 },
      );
    breetEnvironment();

    const payload = await req.json();

    if (!payload || typeof payload.event !== "string") {
      return NextResponse.json(
        { error: "Malformed payload container" },
        { status: 400 },
      );
    }

    if (!isBreetTrackedEvent(payload.event))
      return NextResponse.json({ success: true });
    if (typeof payload.id !== "string" || !payload.id)
      return NextResponse.json(
        { error: "Missing provider ID" },
        { status: 400 },
      );
    const eventId = await enqueueBreetEvent(payload);
    const processed = await attemptBreetEvent(eventId);
    return NextResponse.json(
      { success: true, queued: !processed },
      { status: processed ? 200 : 202 },
    );
  } catch (error: any) {
    console.error("💥 WEBHOOK PIPELINE CRASH:", error.message);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 },
    );
  }
}
