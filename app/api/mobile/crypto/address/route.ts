import { NextRequest } from "next/server";
import { apiSuccess, apiError, handleCorsPreflight } from "@/lib/api/response";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import { isUuid } from "@/lib/uuid";
import { parseCryptoAmount } from "@/lib/payments/breet-estimate";
import { prepareBreetCheckout } from "@/lib/payments/breet-prepare-checkout";

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function POST(request: NextRequest) {
  try {
    let donorId: string | null = null;
    if (request.headers.get("authorization")) {
      const authResult = await authenticateMobileRequest(request);
      if (authResult.errorResponse) return authResult.errorResponse;
      donorId = authResult.user?.id ?? null;
    }

    const rateLimited = enforceRateLimit(request, {
      namespace: "mobile_crypto_address",
      limit: 10,
      windowMs: 60_000,
      ...(donorId ? { identifier: donorId } : {}),
    });
    if (rateLimited) return rateLimited;

    const body = await request.json();
    const { causeId } = body;
    const rawAmount = body.amount ?? body.amountCrypto;
    const expectedAmount = parseCryptoAmount(
      typeof rawAmount === "number" ? String(rawAmount) : rawAmount,
    );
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

    const result = await prepareBreetCheckout({
      causeId,
      donorId,
      guestLabel: "mobile_guest",
      guestReceiptEmail: body.receiptEmail ?? body.donorEmail,
      expectedAmount,
      signingSecret,
    });
    if ("error" in result) return apiError(result.error, result.status);
    const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(result.data.address)}`;
    return apiSuccess(
      { ...result.data, asset: "USDT", network: "Solana (SPL)", qrCodeUrl },
      200,
      { "Cache-Control": "no-store" },
    );
  } catch (error) {
    console.error("Mobile Crypto Address Error:", error);
    return apiError("Failed to generate crypto address", 500);
  }
}
