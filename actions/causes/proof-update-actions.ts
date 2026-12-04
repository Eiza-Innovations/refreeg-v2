"use server";

import { auth } from "@/lib/auth/auth";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { isOwnUploadKey } from "@/lib/s3/owned-key";
import { receiptDetailsSchema } from "@/lib/schemas/proof-update.schema";
import {
  MAX_PROOF_FILES,
  MIN_PROOF_DESCRIPTION,
  PROOF_MILESTONES,
  toProofMedia,
} from "@/lib/causes/proof-constants";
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
  const milestoneRaw = String(formData.get("milestone") || "general");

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

  const milestone =
    PROOF_MILESTONES.find((value) => String(value) === milestoneRaw) ?? null;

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

  // The receipt and its milestone link must land together.
  try {
    await prisma.$transaction(async (tx) => {
      const update = await tx.campaign_proof_updates.create({
        data: {
          cause_id: causeId,
          user_id: userId,
          milestone,
          description,
          media,
          receipt_title: receipt.receiptTitle || null,
          vendor: receipt.vendor || null,
          receipt_date: receipt.receiptDate
            ? new Date(receipt.receiptDate)
            : null,
          amount: receipt.amount
            ? Number(receipt.amount.replace(/,/g, ""))
            : null,
          invoice_number: receipt.invoiceNumber || null,
        },
        select: { id: true },
      });

      const awaitingInfo = await tx.campaign_proof_updates.findMany({
        where: { cause_id: causeId, milestone, status: "need_info" },
        select: { id: true },
      });
      if (awaitingInfo.length > 0) {
        const awaitingIds = awaitingInfo.map((row) => row.id);
        await tx.campaign_proof_updates.updateMany({
          where: { id: { in: awaitingIds } },
          data: { status: "superseded" },
        });
        await tx.campaign_proof_requirements.updateMany({
          where: { submitted_update_id: { in: awaitingIds } },
          data: { submitted_update_id: update.id },
        });
        return;
      }

      const requirement = await tx.campaign_proof_requirements.findFirst({
        where: {
          cause_id: causeId,
          status: "pending",
          ...(milestone ? { milestone } : {}),
        },
        orderBy: { crossed_at: "asc" },
        select: { id: true },
      });
      if (requirement) {
        await tx.campaign_proof_requirements.updateMany({
          where: { id: requirement.id, status: "pending" },
          data: { status: "submitted", submitted_update_id: update.id },
        });
      }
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
