import { after, NextRequest } from "next/server";
import {
  apiSuccess,
  apiError,
  apiPaginated,
  handleCorsPreflight,
} from "@/lib/api/response";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import {
  listPetitions,
  countPetitions,
} from "@/actions/petitions/petition-actions";
import {
  withMobileCache,
  invalidateMobileCachePrefix,
} from "@/lib/api/mobile-cache";
import { isOwnUploadKey } from "@/lib/s3/owned-key";
import { getOrganizationGate } from "@/lib/organizations/verification-gate";
import { notifyManagersOfCreation } from "@/lib/organizations/organization-mail";
import { prisma } from "@/lib/prisma";

function stripPetitionCreatorSecrets(petition: any) {
  if (!petition || typeof petition !== "object") return petition;
  const sanitized = { ...petition };
  if (sanitized.user && typeof sanitized.user === "object") {
    const { email: _e, ...safeUser } = sanitized.user;
    sanitized.user = safeUser;
  }
  if (sanitized.profiles && typeof sanitized.profiles === "object") {
    const { email: _pe, ...safeProfiles } = sanitized.profiles;
    sanitized.profiles = safeProfiles;
  }
  return sanitized;
}

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category") || undefined;
    const search = searchParams.get("search") || undefined;
    const sortBy = (searchParams.get("sortBy") as any) || "latest";
    const rawLimit = parseInt(searchParams.get("limit") || "10", 10);
    const rawOffset = parseInt(searchParams.get("offset") || "0", 10);
    const limit = Math.min(Math.max(isNaN(rawLimit) ? 10 : rawLimit, 1), 50);
    const offset = Math.max(isNaN(rawOffset) ? 0 : rawOffset, 0);

    const options = {
      category,
      search,
      sortBy,
      limit,
      offset,
    };

    const cacheKey = `petitions:${category || ""}:${search || ""}:${sortBy}:${limit}:${offset}`;
    const [petitions, total] = await withMobileCache(cacheKey, 5000, () =>
      Promise.all([listPetitions(options), countPetitions(options)]),
    );

    return apiPaginated(
      petitions.map(stripPetitionCreatorSecrets),
      total,
      limit,
      offset,
    );
  } catch (error: any) {
    console.error("Mobile API Get Petitions Error:", error);
    return apiError("Internal server error", 500);
  }
}

export async function POST(request: NextRequest) {
  const { user, errorResponse } = await authenticateMobileRequest(request);
  if (errorResponse) return errorResponse;

  try {
    const organization = await getOrganizationGate(user!.id, "create");
    if (organization.block) {
      return apiError(organization.block.message, 403);
    }

    const body = await request.json();

    const rawGoal = body.goal ?? body.targetSignatures;
    if (
      !body.title ||
      !body.category ||
      rawGoal === undefined ||
      rawGoal === null
    ) {
      return apiError(
        "Missing required fields (title, category, targetSignatures)",
        400,
      );
    }

    const parsedGoal = Number(rawGoal);
    if (!Number.isFinite(parsedGoal) || parsedGoal <= 0) {
      return apiError("Target signatures must be a positive number", 400);
    }
    const goalInt = Math.round(parsedGoal);

    if (
      body.coverImageS3Key &&
      !isOwnUploadKey(body.coverImageS3Key, "petitions", user!.id)
    ) {
      return apiError("Invalid cover image upload key", 400);
    }

    if (body.multimediaS3Keys !== undefined) {
      if (
        !Array.isArray(body.multimediaS3Keys) ||
        body.multimediaS3Keys.some(
          (k: unknown) => !isOwnUploadKey(k, "petitions", user!.id),
        )
      ) {
        return apiError("Invalid multimedia upload key", 400);
      }
    }

    const petitionId = crypto.randomUUID();

    let daysActive = null;
    if (body.startDate && body.endDate) {
      const startDate = new Date(body.startDate);
      const endDate = new Date(body.endDate);
      if (!isNaN(startDate.getTime()) && !isNaN(endDate.getTime())) {
        daysActive = Math.ceil(
          (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24),
        );
      }
    }

    const petition = await prisma.$transaction(async (tx) => {
      const newPetition = await tx.petitions.create({
        data: {
          id: petitionId,
          user_id: user!.id,
          title: body.title,
          description:
            typeof body.description === "string"
              ? body.description
              : typeof body.summary === "string"
                ? body.summary
                : "",
          category: body.category,
          goal: goalInt,
          status: "pending",
          image: body.coverImageS3Key || null,
          days_active: daysActive,
          multimedia: body.multimediaS3Keys || [],
          video_links: body.video_links || [],
        },
      });

      if (Array.isArray(body.sections) && body.sections.length > 0) {
        await tx.petition_sections.createMany({
          data: body.sections.map((section: any) => ({
            petition_id: newPetition.id,
            heading: section.heading,
            description: section.description,
          })),
        });
      }

      return newPetition;
    });

    await Promise.allSettled([
      (async () => {
        try {
          const { createNotification } =
            await import("@/lib/notifications/notification-service");
          await createNotification({
            userId: user!.id,
            title: "Petition submitted for review 📝",
            message: `Your petition "${body.title}" has been registered and is under moderation.`,
            type: "petition_signed",
            data: { petitionId: petition.id },
          });
        } catch (notifErr) {
          console.warn("Failed to create petition notification:", notifErr);
        }
      })(),
      (async () => {
        try {
          const profile = await prisma.user.findUnique({
            where: { id: user!.id },
            select: { fullName: true, email: true },
          });

          if (profile?.email) {
            const baseUrl =
              process.env.NEXT_PUBLIC_APP_URL || "https://www.refreeg.com";
            const reviewUrl = `${baseUrl}/dashboard/admin/petitions?tab=pending`;

            const {
              sendPetitionSubmissionAdminNotification,
              sendPetitionUnderReviewEmail,
            } = await import("@/services/mail");

            sendPetitionSubmissionAdminNotification(
              profile.fullName || "User",
              profile.email,
              body.title,
              reviewUrl,
            ).catch((err) => console.error("Admin notification error:", err));

            sendPetitionUnderReviewEmail({
              petitionName: body.title,
              userEmail: profile.email,
              userName: profile.fullName || "User",
            }).catch((err) =>
              console.error("User email notification error:", err),
            );
          }
        } catch (mailErr) {
          console.warn("Failed to dispatch petition emails:", mailErr);
        }
      })(),
    ]);

    after(() => notifyManagersOfCreation(user!.id, "petition", body.title));
    invalidateMobileCachePrefix("petitions:");
    return apiSuccess(petition, 201);
  } catch (error: any) {
    console.error("Mobile API Create Petition Error:", error);
    return apiError("Internal server error", 500);
  }
}
