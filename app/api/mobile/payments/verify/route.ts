import { NextRequest } from "next/server";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import {
  apiError,
  handleCorsPreflight,
  parseJsonObjectBody,
} from "@/lib/api/response";
import { handleMobilePaymentVerification } from "@/lib/payments/mobile-verify-helper";

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function GET(request: NextRequest) {
  try {
    const rateLimited = enforceRateLimit(request, {
      namespace: "mobile_payments_verify",
      limit: 40,
      windowMs: 60_000,
    });
    if (rateLimited) return rateLimited;

    const { searchParams } = new URL(request.url);
    const reference = searchParams.get("reference");
    return await handleMobilePaymentVerification(reference);
  } catch (error: unknown) {
    console.error("Mobile API Payment Verification Error (GET):", error);
    return apiError("Failed to verify payment", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const rateLimited = enforceRateLimit(request, {
      namespace: "mobile_payments_verify",
      limit: 40,
      windowMs: 60_000,
    });
    if (rateLimited) return rateLimited;

    const parsed = await parseJsonObjectBody(request);
    if ("response" in parsed) return parsed.response;
    const reference =
      typeof parsed.data.reference === "string" ? parsed.data.reference : null;
    return await handleMobilePaymentVerification(reference);
  } catch (error: unknown) {
    console.error("Mobile API Payment Verification Error (POST):", error);
    return apiError("Failed to verify payment", 500);
  }
}
