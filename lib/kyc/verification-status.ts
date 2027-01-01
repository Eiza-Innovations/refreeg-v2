import { appUrl } from "@/lib/app-url";
import { parseDiditSessionId } from "@/lib/didit";
import { syncDiditSessionForRow } from "@/lib/didit-processing";
import { prisma } from "@/lib/prisma";
import { kycUserIdSchema } from "@/lib/schemas/kyc-review.schema";
import type { KycVerification } from "@/types/kyc-types";

const ALLOWED_KYC_CALLBACK_HOSTS = new Set([
  "refreeg.com",
  "www.refreeg.com",
  "apps.refreeg.com",
]);

/** Validates mobile/web Didit redirect callback URLs against allowed schemes/hosts. */
export function isAllowedKycCallbackUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "refreeg:") return true;
    return (
      parsed.protocol === "https:" &&
      (ALLOWED_KYC_CALLBACK_HOSTS.has(parsed.hostname.toLowerCase()) ||
        parsed.hostname === new URL(appUrl()).hostname)
    );
  } catch {
    return false;
  }
}

/**
 * Loads the latest KYC verification row for a trusted `userId`, syncing any
 * open Didit session and normalizing `document_url` for client display.
 */
export async function getVerificationStatusCore(
  userId: string,
): Promise<{ status: KycVerification | null; error: string | null }> {
  const parsedId = kycUserIdSchema.safeParse({ userId });
  if (!parsedId.success) {
    return {
      status: null,
      error: parsedId.error.issues[0]?.message ?? "Invalid user id",
    };
  }

  let data = await prisma.kyc_verifications.findFirst({
    where: { user_id: userId },
    orderBy: { created_at: "desc" },
  });

  if (
    data?.document_type === "didit" &&
    ["pending", "in_progress", "resubmitted", "rejected"].includes(data.status)
  ) {
    if (parseDiditSessionId(data.document_url)) {
      try {
        if (await syncDiditSessionForRow(data)) {
          const updated = await prisma.kyc_verifications.findUnique({
            where: { id: data.id },
          });
          if (updated) data = updated;
        }
      } catch (syncError) {
        console.error("[KYC Sync] Error syncing Didit session:", syncError);
      }
    } else if (data.status !== "resubmitted" && data.status !== "rejected") {
      data.status = "in_progress";
    }
  }

  if (data?.document_url) {
    let normalizedUrl = data.document_url;
    if (data.document_type === "didit" && normalizedUrl.includes(":::")) {
      normalizedUrl = normalizedUrl.split(":::")[1] || normalizedUrl;
    }

    if (
      !normalizedUrl.startsWith("http") &&
      !normalizedUrl.startsWith("/api/s3/image")
    ) {
      normalizedUrl = `/api/s3/image?key=${encodeURIComponent(normalizedUrl)}`;
    }
    data = { ...data, document_url: normalizedUrl };
  }

  return { status: data as KycVerification | null, error: null };
}
