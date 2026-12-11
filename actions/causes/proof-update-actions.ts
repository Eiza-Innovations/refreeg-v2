"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth/auth";
import {
  MAX_PROOF_FILES,
  MIN_PROOF_DESCRIPTION,
  parseProofMilestone,
  toProofMedia,
} from "@/lib/causes/proof-constants";
import { createProofUpdate } from "@/lib/causes/proof-updates";
import { prisma } from "@/lib/prisma";
import { isOwnUploadKey } from "@/lib/s3/owned-key";
import { receiptDetailsSchema } from "@/lib/schemas/proof-update.schema";
import type { ProofMediaEntry } from "@/types/proof-types";

/**
 * Creator submits a fund-use update (milestone-tagged or voluntary).
 */
export async function submitProofUpdate(formData: FormData) {
  const session = await auth();
  if (!session?.user?.id) return { success: false, error: "Not authenticated" };
  const userId = session.user.id;

  const causeId = String(formData.get("causeId") || "");
  const description = String(formData.get("description") || "").trim();
  const milestoneParsed = parseProofMilestone(
    formData.get("milestone") || "general",
  );
  if (!milestoneParsed.ok) {
    return { success: false, error: milestoneParsed.error };
  }

  const cause = await prisma.cause.findUnique({
    where: { id: causeId },
    select: { userId: true },
  });
  if (!cause || cause.userId !== userId) {
    return {
      success: false,
      error: "You can only post updates for your own campaign.",
    };
  }
  if (description.length < MIN_PROOF_DESCRIPTION) {
    return {
      success: false,
      error: `Please describe how the funds were used (at least ${MIN_PROOF_DESCRIPTION} characters).`,
    };
  }

  const media: ProofMediaEntry[] = [];
  for (const item of formData.getAll("media")) {
    let uploaded: { key?: unknown; name?: unknown } | null;
    try {
      uploaded = JSON.parse(String(item));
    } catch {
      return { success: false, error: "Invalid upload." };
    }
    if (!isOwnUploadKey(uploaded?.key, "causes", userId, causeId)) {
      return { success: false, error: "Invalid upload." };
    }
    media.push(toProofMedia(uploaded.key, uploaded.name));
  }

  if (media.length === 0) {
    return {
      success: false,
      error: "Attach at least one photo, video or document.",
    };
  }
  if (media.length > MAX_PROOF_FILES) {
    return { success: false, error: `Maximum ${MAX_PROOF_FILES} files.` };
  }

  const details = receiptDetailsSchema.safeParse({
    receiptTitle: String(formData.get("receiptTitle") ?? ""),
    vendor: String(formData.get("vendor") ?? ""),
    receiptDate: String(formData.get("receiptDate") ?? ""),
    amount: String(formData.get("amount") ?? ""),
    invoiceNumber: String(formData.get("invoiceNumber") ?? ""),
  });
  if (!details.success) {
    return { success: false, error: details.error.issues[0].message };
  }
  const receipt = details.data;

  try {
    await createProofUpdate({
      causeId,
      userId,
      milestone: milestoneParsed.milestone,
      description,
      media,
      receiptTitle: receipt.receiptTitle,
      vendor: receipt.vendor,
      receiptDate: receipt.receiptDate,
      amount: receipt.amount,
      invoiceNumber: receipt.invoiceNumber,
    });
  } catch (error) {
    console.error("[Proof Updates] Submit failed:", error);
    return { success: false, error: "Could not save your update." };
  }

  revalidatePath("/dashboard/admin/receipts");
  revalidatePath("/dashboard/causes");
  revalidatePath(`/campaigns/${causeId}`);
  return { success: true };
}
