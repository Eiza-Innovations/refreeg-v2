import { NextRequest, NextResponse } from "next/server";
import type { PaymentProviderType } from "@/types";
import Paystack from "@/services/paystack";
import { prisma } from "@/lib/prisma";
import { processSuccessfulCharge } from "@/lib/payments/paystack-charge-processing";
import {
  processFlutterwaveCharge,
  verifyFlutterwaveTransaction,
} from "@/lib/payments/flutterwave-charge-processing";
import { isTerminalChargeFailure } from "@/lib/payments/webhook-outcomes";
import { recordPaymentOutcome } from "@/lib/campaign-analytics/funnel-server";
import { wishlistSharePath } from "@/lib/wishlist/payout";
import { toIso } from "@/lib/wishlist/mappers";

export async function POST(request: NextRequest) {
  try {
    let body: {
      reference?: unknown;
      provider?: PaymentProviderType;
      transaction_id?: unknown;
    };
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload", success: false },
        { status: 400 },
      );
    }

    const reference =
      typeof body?.reference === "string" ? body.reference.trim() : "";
    const provider = body?.provider;
    const rawTransactionId = body?.transaction_id;

    if (!reference) {
      return NextResponse.json(
        { error: "Transaction reference is required" },
        { status: 400 },
      );
    }

    const transactionId =
      typeof rawTransactionId === "string" ||
      typeof rawTransactionId === "number"
        ? String(rawTransactionId).trim()
        : undefined;

    if (transactionId && !/^\d+$/.test(transactionId)) {
      return NextResponse.json(
        { error: "Invalid transaction_id", success: false },
        { status: 400 },
      );
    }

    // Fast path: if the provider's webhook already verified and recorded this
    // charge in our database, skip redundant external provider HTTP calls and
    // return the gift summary immediately.
    const [completedGift, completedDonation] = await Promise.all([
      prisma.wishlist_contributions.findFirst({
        where: { paystack_reference: reference, status: "completed" },
        select: {
          amount: true,
          name: true,
          is_anonymous: true,
          created_at: true,
          item: {
            select: {
              name: true,
              wishlist: {
                select: {
                  title: true,
                  slug: true,
                  user: { select: { username: true } },
                },
              },
            },
          },
        },
      }),
      prisma.donation.findFirst({
        where: { paystack_reference: reference, status: "completed" },
        select: { id: true },
      }),
    ]);

    if (completedGift) {
      const gift = completedGift.item
        ? {
            itemName: completedGift.item.name,
            amount: Number(completedGift.amount),
            giverName: completedGift.is_anonymous
              ? "Anonymous"
              : completedGift.name || "A giver",
            wishlistTitle: completedGift.item.wishlist.title,
            sharePath: wishlistSharePath(
              completedGift.item.wishlist.user.username,
              completedGift.item.wishlist.slug,
            ),
            createdAt: toIso(completedGift.created_at),
          }
        : null;
      return NextResponse.json({ success: true, verified: true, gift });
    }

    if (completedDonation) {
      return NextResponse.json({ success: true, verified: true });
    }

    if (provider === "flutterwave") {
      const full = await verifyFlutterwaveTransaction(reference, transactionId);

      if (!full || full.status !== "successful") {
        return NextResponse.json({ success: true, verified: false });
      }

      // verified:true must mean "verified AND recorded" — the giver's
      // confirmation screen depends on it. A charge the provider took but we
      // could not record is reported as pending, never as verified.
      try {
        const result = await processFlutterwaveCharge({
          txRef: reference,
          transactionId,
          verifiedTransaction: full,
        });

        if (!result.ok) {
          console.error(
            `[verify] Flutterwave charge not recorded for ${reference}: ${result.reason}`,
          );
          if (isTerminalChargeFailure(result.reason)) {
            return NextResponse.json({ success: true, verified: false });
          }
          return NextResponse.json({
            success: true,
            verified: false,
            pending: true,
          });
        }
      } catch (donationErr) {
        console.error(
          `[verify] Flutterwave recording failed for ${reference}:`,
          donationErr,
        );
        return NextResponse.json({
          success: true,
          verified: false,
          pending: true,
        });
      }

      return NextResponse.json({ success: true, verified: true });
    }

    const transaction = await Paystack.verifyTransactionFull(reference);
    const isSuccessful = transaction?.status === "success";
    await recordPaymentOutcome(reference, transaction ?? {}).catch((error) =>
      console.error("Funnel outcome not recorded:", error),
    );

    if (!isSuccessful) {
      return NextResponse.json({ success: true, verified: false });
    }

    // Same contract as the Flutterwave path: money left the giver's account,
    // so a recording failure is "pending", not "declined" and never
    // "verified" without a ledger row.
    try {
      const result = await processSuccessfulCharge(reference, transaction);
      if (!result.ok) {
        console.error(
          `[verify] Paystack charge not recorded for ${reference}: ${result.reason}`,
        );
        if (isTerminalChargeFailure(result.reason)) {
          return NextResponse.json({ success: true, verified: false });
        }
        return NextResponse.json({
          success: true,
          verified: false,
          pending: true,
        });
      }

      return NextResponse.json({
        success: true,
        verified: true,
        ...(result.gift ? { gift: result.gift } : {}),
      });
    } catch (processingError) {
      console.error(
        `[verify] Paystack recording failed for ${reference}:`,
        processingError,
      );
      return NextResponse.json({
        success: true,
        verified: false,
        pending: true,
      });
    }
  } catch (error: unknown) {
    console.error("Payment verification error:", error);
    const errorMessage =
      error instanceof Error
        ? error.message
        : typeof error === "object" &&
            error !== null &&
            "message" in error &&
            typeof (error as { message?: unknown }).message === "string"
          ? String((error as { message: string }).message)
          : "Failed to verify payment";

    return NextResponse.json(
      {
        error: errorMessage,
        success: false,
      },
      { status: 500 },
    );
  }
}
