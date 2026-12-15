import { NextRequest } from "next/server";
import {
  apiError,
  apiPaginated,
  handleCorsPreflight,
} from "@/lib/api/response";
import { withMobileCache } from "@/lib/api/mobile-cache";
import { authenticateMobileRequest } from "@/lib/auth/mobile-auth";
import { listMobileDonorsPage } from "@/lib/causes/mobile-cause-detail";
import { prisma } from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";

const DONORS_CACHE_TTL_MS = 5_000;

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!id?.trim()) {
      return apiError("Cause not found", 404);
    }

    let authUserId: string | undefined;
    if (request.headers.get("authorization")) {
      const authResult = await authenticateMobileRequest(request);
      if (authResult.errorResponse) return authResult.errorResponse;
      authUserId = authResult.user?.id;
    }

    const cause = await prisma.cause.findUnique({
      where: isUuid(id) ? { id } : { slug: id },
      select: {
        id: true,
        userId: true,
        status: true,
        compliance_paused: true,
      },
    });
    if (!cause) {
      return apiError("Cause not found", 404);
    }

    const isPublic = cause.status === "approved" && !cause.compliance_paused;
    if (!isPublic && authUserId !== cause.userId) {
      return apiError("Cause not found", 404);
    }

    const { searchParams } = new URL(request.url);
    const rawLimit = Number.parseInt(searchParams.get("limit") || "50", 10);
    const rawOffset = Number.parseInt(searchParams.get("offset") || "0", 10);
    const limit = Math.min(
      Math.max(Number.isNaN(rawLimit) ? 50 : rawLimit, 1),
      100,
    );
    const offset = Math.max(Number.isNaN(rawOffset) ? 0 : rawOffset, 0);

    const page = isPublic
      ? await withMobileCache(
          `causes:donors:${cause.id}:${limit}:${offset}`,
          DONORS_CACHE_TTL_MS,
          () => listMobileDonorsPage(cause.id, limit, offset),
        )
      : await listMobileDonorsPage(cause.id, limit, offset);

    return apiPaginated(page.donors, page.total, limit, offset);
  } catch (error) {
    console.error("Mobile API Get Cause Donors Error:", error);
    return apiError("Internal server error", 500);
  }
}
