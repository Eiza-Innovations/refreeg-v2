import { NextRequest } from "next/server";
import { apiSuccess, apiError, handleCorsPreflight } from "@/lib/api/response";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import { isOwnUploadKey } from "@/lib/s3/owned-key";
import { isUuid } from "@/lib/uuid";
import {
  proofUpdateAuthorSelect,
  publicProofUpdateSelect,
} from "@/lib/causes/proof-updates";
import {
  MAX_PROOF_FILES,
  MIN_PROOF_DESCRIPTION,
  toProofMedia,
} from "@/lib/causes/proof-constants";
import type { ProofMediaEntry } from "@/types/proof-types";
import { prisma } from "@/lib/prisma";

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!isUuid(id)) {
      return apiError("Invalid cause id", 400);
    }

    let authUserId: string | undefined;
    if (request.headers.get("authorization")) {
      const authResult = await authenticateMobileRequest(request);
      authUserId = authResult.user?.id;
    }

    const cause = await prisma.cause.findUnique({
      where: { id },
      select: { id: true, userId: true },
    });

    if (!cause) {
      return apiError("Cause not found", 404);
    }

    const isOwner = authUserId === cause.userId;

    const orderBy = { created_at: "desc" } as const;

    // The owner gets the full row, including reviewer notes.
    const updates = isOwner
      ? await prisma.campaign_proof_updates.findMany({
          where: { cause_id: id },
          orderBy,
          include: { user: proofUpdateAuthorSelect },
        })
      : await prisma.campaign_proof_updates.findMany({
          where: { cause_id: id, status: "approved" },
          orderBy,
          select: publicProofUpdateSelect,
        });

    return apiSuccess(updates);
  } catch (error: any) {
    console.error("Mobile API Get Proof Updates Error:", error);
    return apiError("Internal server error", 500);
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user, errorResponse } = await authenticateMobileRequest(request);
  if (errorResponse) return errorResponse;

  try {
    const { id } = await params;
    if (!isUuid(id)) {
      return apiError("Invalid cause id", 400);
    }
    const body = await request.json();

    const cause = await prisma.cause.findUnique({
      where: { id },
      select: { id: true, userId: true, title: true },
    });

    if (!cause) {
      return apiError("Cause not found", 404);
    }

    if (cause.userId !== user!.id) {
      return apiError("You can only post updates for your own cause.", 403);
    }

    const description = String(body.description || "").trim();
    if (description.length < MIN_PROOF_DESCRIPTION) {
      return apiError(
        `Please describe how the funds were used (at least ${MIN_PROOF_DESCRIPTION} characters).`,
        400,
      );
    }

    const media = Array.isArray(body.media) ? body.media : [];
    if (media.length === 0) {
      return apiError("Attach at least one photo, video, or document.", 400);
    }

    if (media.length > MAX_PROOF_FILES) {
      return apiError(`Maximum ${MAX_PROOF_FILES} files allowed.`, 400);
    }

    const normalizedMedia: ProofMediaEntry[] = [];
    for (const item of media) {
      const key = typeof item === "string" ? item : item?.key;
      if (!isOwnUploadKey(key, "causes", user!.id)) {
        return apiError("Invalid proof media upload key.", 400);
      }
      if (
        typeof item === "object" &&
        item !== null &&
        item.url !== undefined &&
        !isOwnUploadKey(item.url, "causes", user!.id)
      ) {
        return apiError("Invalid proof media URL.", 400);
      }
      normalizedMedia.push(toProofMedia(key, item?.name));
    }

    const milestoneRaw = body.milestone;
    const milestone =
      milestoneRaw && Number(milestoneRaw) > 0 ? Number(milestoneRaw) : null;

    const update = await prisma.campaign_proof_updates.create({
      data: {
        cause_id: id,
        user_id: user!.id,
        milestone,
        description,
        media: normalizedMedia,
        status: "pending",
      },
    });

    const requirement = await prisma.campaign_proof_requirements.findFirst({
      where: {
        cause_id: id,
        status: "pending",
        ...(milestone ? { milestone } : {}),
      },
      orderBy: { crossed_at: "asc" },
    });

    if (requirement) {
      await prisma.campaign_proof_requirements.update({
        where: { id: requirement.id },
        data: {
          status: "submitted",
          submitted_update_id: update.id,
        },
      });
    }

    return apiSuccess(update, 201);
  } catch (error: any) {
    console.error("Mobile API Submit Proof Update Error:", error);
    return apiError("Internal server error", 500);
  }
}
