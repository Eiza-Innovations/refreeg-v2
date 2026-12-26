import { NextResponse } from "next/server";
import { createSubscription } from "@/lib/donations/subscriptions";
import { settleWithdrawal } from "@/lib/money-wallet/settle-withdrawal";
import { syncChargeReturns } from "@/lib/money-wallet/sync-returns";
import { isMoneyWalletEnabled } from "@/lib/money-wallet/config";
import { processSuccessfulCharge } from "@/lib/payments/paystack-charge-processing";
import { webhookStatusForCharge } from "@/lib/payments/webhook-outcomes";
import { recordPaymentOutcome } from "@/lib/campaign-analytics/funnel-server";
import crypto from "crypto";

interface PaystackWebhookData {
  event: string;
  data: {
    reference?: string;
    transaction_reference?: string;
    transaction?: { reference?: string };
    subscription_code?: string;
    email_token?: string;
    amount: number;
    plan?: {
      interval: string;
    };
    metadata?: {
      user_id?: string;
      cause_id?: string;
      amount?: number;
      tip_amount?: number;
      customer_name?: string;
      email?: string;
      message?: string;
      is_anonymous?: boolean;
      plan?: string;
      pledge_flow?: string;
      pledge_id?: string;
    };
  };
}

export async function POST(request: Request) {
  try {
    const payload = await request.text();
    if (!payload) {
      return new NextResponse(
        JSON.stringify({ error: "Empty payload received" }),
        { status: 400 },
      );
    }

    const signature = request.headers.get("x-paystack-signature");
    if (!signature) {
      return new NextResponse(
        JSON.stringify({ error: "Missing webhook signature" }),
        { status: 400 },
      );
    }

    const secretKey = process.env.PAYSTACK_SECRET_KEY;
    if (!secretKey) {
      return new NextResponse(
        JSON.stringify({ error: "Server configuration error" }),
        { status: 500 },
      );
    }

    const hash = crypto
      .createHmac("sha512", secretKey)
      .update(payload)
      .digest("hex");

    const hashBuf = Buffer.from(hash, "utf8");
    const signatureBuf = Buffer.from(signature, "utf8");
    if (
      hashBuf.length !== signatureBuf.length ||
      !crypto.timingSafeEqual(hashBuf, signatureBuf)
    ) {
      return new NextResponse(
        JSON.stringify({ error: "Invalid webhook signature" }),
        { status: 400 },
      );
    }

    const webhookData = JSON.parse(payload) as PaystackWebhookData;
    if (!webhookData?.event) {
      return new NextResponse(
        JSON.stringify({ error: "Invalid webhook data structure" }),
        { status: 400 },
      );
    }

    const { event, data } = webhookData;

    switch (event) {
      case "charge.success": {
        const reference = data?.reference;
        if (!reference) {
          return new NextResponse(
            JSON.stringify({ error: "Missing reference" }),
            { status: 400 },
          );
        }

        await recordPaymentOutcome(reference, { status: "success" });

        const result = await processSuccessfulCharge(reference);
        if (result.ok) {
          return new NextResponse(
            JSON.stringify({
              message: "Charge recorded",
              reason: result.reason,
            }),
            { status: 200 },
          );
        }
        console.error(
          `[Paystack Webhook] Charge not recorded for ${reference}: ${result.reason}`,
        );
        return new NextResponse(
          JSON.stringify({
            message: "Charge not recorded",
            reason: result.reason,
          }),
          { status: webhookStatusForCharge(result.reason) },
        );
      }

      case "transfer.success":
      case "transfer.failed":
      case "transfer.reversed": {
        if (data?.reference) {
          await settleWithdrawal(
            data.reference,
            event.slice("transfer.".length) as
              "success" | "failed" | "reversed",
          );
        }
        return new NextResponse(
          JSON.stringify({ message: "Transfer recorded" }),
          { status: 200 },
        );
      }

      case "refund.pending":
      case "refund.processing":
      case "refund.processed":
      case "refund.failed":
      case "refund.needs-attention":
      case "charge.dispute.create":
      case "charge.dispute.remind":
      case "charge.dispute.resolve": {
        const reference =
          data?.transaction_reference ?? data?.transaction?.reference;
        if (reference && isMoneyWalletEnabled) {
          await syncChargeReturns(reference);
        }
        return new NextResponse(
          JSON.stringify({ message: "Return recorded" }),
          { status: 200 },
        );
      }

      case "subscription.create": {
        const metadata = data?.metadata;
        if (!metadata?.cause_id) {
          return new NextResponse(
            JSON.stringify({ message: "Metadata missing cause_id, skipping" }),
            { status: 200 },
          );
        }

        await createSubscription({
          user_id: metadata.user_id || undefined,
          cause_id: String(metadata.cause_id),
          paystack_subscription_code: data.subscription_code!,
          paystack_email_token: data.email_token,
          amount: Number(metadata.amount),
          interval: data.plan?.interval || "monthly",
          status: "active",
        });

        return new NextResponse(
          JSON.stringify({ message: "Subscription received" }),
          { status: 200 },
        );
      }

      default:
        return new NextResponse(
          JSON.stringify({ message: "Webhook event not supported yet" }),
          { status: 200 },
        );
    }
  } catch (e) {
    console.error("Webhook processing error:", e);
    return new NextResponse(
      JSON.stringify({
        error: e instanceof Error ? e.message : "Internal Error",
      }),
      { status: 500 },
    );
  }
}
