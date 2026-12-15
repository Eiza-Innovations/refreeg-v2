import { NextRequest } from "next/server";
import {
  apiSuccess,
  apiError,
  handleCorsPreflight,
  parseJsonObjectBody,
} from "@/lib/api/response";
import {
  withMobileCache,
  invalidateMobileCachePrefix,
} from "@/lib/api/mobile-cache";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import { MIN_CAUSE_GOAL } from "@/lib/causes/campaign-constants";
import {
  buildMobileCauseDetail,
  mobileCauseInclude,
} from "@/lib/causes/mobile-cause-detail";
import {
  createMobileCauseEdit,
  mobileCauseUploadError,
  parseMobileCauseSchedule,
} from "@/lib/causes/mobile-cause-edit";
import { hasPendingCauseEdit } from "@/lib/causes/pending-cause-edit";
import {
  CauseDeleteBlockedError,
  removeCause,
} from "@/lib/causes/remove-cause";
import { getBlockedUserIds } from "@/lib/moderation/moderation-service";
import { isUuid } from "@/lib/uuid";
import { prisma } from "@/lib/prisma";
import type { MobileCauseEditBody } from "@/types/mobile-cause-types";

const CAUSE_DETAIL_CACHE_TTL_MS = 5_000;

const notFound = () => apiError("Cause not found", 404);
const pendingEditError = () =>
  apiError("You already have a pending edit for this cause.", 400);

function serverError(label: string, error: unknown) {
  console.error(`Mobile API ${label} Cause Error:`, error);
  return apiError("Internal server error", 500);
}

/** The signed-in user's own cause, or the response that refuses them. */
async function requireOwnCause(
  params: Promise<{ id: string }>,
  userId: string,
  verb: "update" | "delete",
) {
  const { id } = await params;
  if (!isUuid(id)) return { refusal: apiError("Invalid cause id", 400) };

  const cause = await prisma.cause.findUnique({ where: { id } });
  if (!cause || cause.deleted_at) return { refusal: notFound() };
  if (cause.userId !== userId) {
    return { refusal: apiError(`Unauthorized to ${verb} this cause`, 403) };
  }
  return { cause };
}

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!id?.trim()) return notFound();

    let authUserId: string | undefined;
    if (request.headers.get("authorization")) {
      const authResult = await authenticateMobileRequest(request);
      authUserId = authResult.user?.id;
    }

    const cause = await prisma.cause.findUnique({
      where: isUuid(id) ? { id } : { slug: id },
      include: mobileCauseInclude,
    });
    if (!cause || cause.deleted_at) return notFound();

    const isPublic = cause.status === "approved" && !cause.compliance_paused;
    if (!isPublic && authUserId !== cause.userId) return notFound();

    const detail = isPublic
      ? await withMobileCache(
          `causes:detail:${cause.id}`,
          CAUSE_DETAIL_CACHE_TTL_MS,
          () => buildMobileCauseDetail(cause),
        )
      : await buildMobileCauseDetail(cause);

    if (!authUserId) return apiSuccess({ ...detail, isFollowing: false });

    const [follow, blocked] = await Promise.all([
      prisma.campaign_follows.findFirst({
        where: { cause_id: cause.id, user_id: authUserId },
        select: { id: true },
      }),
      getBlockedUserIds(authUserId),
    ]);
    if (blocked.includes(cause.userId)) return notFound();

    return apiSuccess({
      ...detail,
      comments: detail.comments.filter(
        (comment) => !comment.user_id || !blocked.includes(comment.user_id),
      ),
      isFollowing: Boolean(follow),
    });
  } catch (error) {
    return serverError("Get", error);
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user, errorResponse } = await authenticateMobileRequest(request);
  if (errorResponse) return errorResponse;

  try {
    const { cause, refusal } = await requireOwnCause(
      params,
      user!.id,
      "update",
    );
    if (refusal) return refusal;

    const parsed = await parseJsonObjectBody(request);
    if ("response" in parsed) return parsed.response;
    const body = parsed.data as MobileCauseEditBody;
    const uploadError = mobileCauseUploadError(body, user!.id);
    if (uploadError) return apiError(uploadError, 400);

    if (await hasPendingCauseEdit(cause.id)) return pendingEditError();

    if (body.sections !== undefined && !Array.isArray(body.sections)) {
      return apiError("Sections must be an array", 400);
    }

    const schedule = parseMobileCauseSchedule(body);
    if ("error" in schedule) return apiError(schedule.error, 400);

    if (typeof body.goal === "boolean") {
      return apiError("Goal must be a valid number", 400);
    }
    const goal = Number(body.goal ?? cause.goal);
    if (
      body.goal != null &&
      !(Number.isFinite(goal) && goal >= MIN_CAUSE_GOAL)
    ) {
      return apiError(`Goal must be at least ₦${MIN_CAUSE_GOAL}`, 400);
    }

    const edit = await createMobileCauseEdit(
      cause,
      body,
      schedule,
      Math.round(goal),
    );

    if (!edit) return pendingEditError();

    invalidateMobileCachePrefix("causes:");
    return apiSuccess(edit, 202);
  } catch (error) {
    return serverError("Update", error);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user, errorResponse } = await authenticateMobileRequest(request);
  if (errorResponse) return errorResponse;

  try {
    const { cause, refusal } = await requireOwnCause(
      params,
      user!.id,
      "delete",
    );
    if (refusal) return refusal;

    await removeCause(cause.id);
    invalidateMobileCachePrefix("causes:");

    return apiSuccess({ message: "Cause deleted successfully" });
  } catch (error: unknown) {
    if (error instanceof CauseDeleteBlockedError) {
      return apiError(error.message, 409);
    }
    return serverError("Delete", error);
  }
}
