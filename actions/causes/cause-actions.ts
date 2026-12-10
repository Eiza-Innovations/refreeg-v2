"use server";

<<<<<<< Updated upstream
import { revalidatePath } from "next/cache";
import { after } from "next/server";
=======
import { randomUUID } from "crypto";
import type { Prisma } from "@prisma/client";
>>>>>>> Stashed changes
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth/auth";
import { getCreationBlock } from "@/lib/auth/require-kyc";
import { warmCauseImage } from "@/lib/media/cause-image-render";
import { resolveCampaignLocation } from "@/lib/locations/campaign-location";
import { notifyManagersOfCreation } from "@/lib/organizations/organization-mail";
import { isCauseSlugTaken } from "@/lib/causes/cause-slug-taken";
import {
  ownedMediaKeys,
  resolveCauseGallery,
  resolveCauseMedia,
  resolveEditCover,
} from "@/lib/causes/cause-upload";
import { requireCampaignLocation } from "@/lib/causes/require-campaign-location";
import { daysBetween } from "@/lib/causes/days-active";
import { notifyAdminsOfCauseSubmission } from "@/lib/causes/notify-cause-submission";
import {
  createIfNoPendingEdit,
  hasPendingCauseEdit,
} from "@/lib/causes/pending-cause-edit";
import { mapPrismaToCause } from "@/lib/causes/map-cause";
import { allocateUniqueCauseSlug } from "@/lib/causes/slug";
import type { Cause, CauseFormData } from "@/types";

const PENDING_EDIT_MESSAGE =
  "You already have a pending edit for this cause. Please wait for it to be reviewed before making another change.";

const parseGoal = (goal: string | number) =>
  typeof goal === "string" ? Number.parseFloat(goal) : goal;

function warmCover(coverImageUrl: string | null) {
  after(() =>
    warmCauseImage(coverImageUrl).catch((err) =>
      console.error("Cause cover warm failed:", err),
    ),
  );
}

/**
 * Create a new cause
 */
export async function createCause(
  userId: string,
  causeData: CauseFormData,
): Promise<Cause> {
  const session = await auth();
  const sessionUserId = session?.user?.id;
  if (!sessionUserId || sessionUserId !== userId) {
    throw new Error("You need to be signed in to create a campaign.");
  }
  const block = await getCreationBlock(sessionUserId);
  if (block) throw new Error(block.message);

  const location = requireCampaignLocation(causeData.location);
  const causeId = crypto.randomUUID();
  const coverImageUrl = causeData.coverImage
    ? await resolveCauseMedia(
        causeData.coverImage,
        sessionUserId,
        causeId,
        "cover",
      )
    : null;
  const daysActive = daysBetween(causeData.startDate, causeData.endDate);
  const multimediaUrls = await resolveCauseGallery(
    causeData.multimedia,
    sessionUserId,
    causeId,
  );

  try {
    const slug = await allocateUniqueCauseSlug(causeData.title, {
      shortId: causeId,
      isTaken: (candidate) => isCauseSlugTaken(candidate),
    });

    const cause = await prisma.$transaction(async (tx) => {
      const newCause = await tx.cause.create({
        data: {
          id: causeId,
          userId,
          title: causeData.title,
          slug,
          category: causeData.category,
          goal: parseGoal(causeData.goal),
          status: "pending",
          image: coverImageUrl,
          daysActive,
          start_date: causeData.startDate
            ? new Date(causeData.startDate)
            : null,
          end_date: causeData.endDate ? new Date(causeData.endDate) : null,
          multimedia: multimediaUrls,
          videoLinks: causeData.video_links || [],
          summary: causeData.summary || null,
          location,
        },
      });

      if (causeData.sections && causeData.sections.length > 0) {
        await tx.cause_sections.createMany({
          data: causeData.sections.map((section) => ({
            cause_id: newCause.id,
            heading: section.heading,
            description: section.description,
          })),
        });
      }

      return newCause;
    });

    await notifyAdminsOfCauseSubmission(
      userId,
      causeData.title,
      "/dashboard/admin/causes?tab=pending",
    );
    warmCover(coverImageUrl);
    after(() =>
      notifyManagersOfCreation(sessionUserId, "campaign", causeData.title),
    );

    revalidatePath("/dashboard/causes");
    return mapPrismaToCause(cause);
  } catch (causeError) {
    console.error("Error creating cause:", causeError);
    throw causeError;
  }
}

/**
 * Submit a cause edit request (goes into cause_edits table)
 */
export async function updateCause(
  causeId: string,
  userId: string,
  causeData: Partial<CauseFormData>,
) {
  const session = await auth();
  const sessionUserId = session?.user?.id;
  if (!sessionUserId || sessionUserId !== userId) {
    throw new Error("You need to be signed in to edit your own campaign.");
  }
  const causeOwnership = await prisma.cause.findUnique({
    where: { id: causeId },
    select: { userId: true, image: true, multimedia: true },
  });
  if (!causeOwnership) throw new Error("Campaign not found.");
  if (causeOwnership.userId !== sessionUserId) {
    throw new Error("You can only request edits for campaigns you own.");
  }

  const existingMediaKeys = ownedMediaKeys(causeOwnership);

  const location = await resolveCampaignLocation(causeData.location);

  if (await hasPendingCauseEdit(causeId)) throw new Error(PENDING_EDIT_MESSAGE);

  const coverImageUrl = await resolveEditCover(
    causeData,
    sessionUserId,
    causeId,
    existingMediaKeys,
  );

  const daysActive = daysBetween(causeData.startDate, causeData.endDate);
  const multimediaUrls = await resolveCauseGallery(
    causeData.multimedia,
    sessionUserId,
    causeId,
    existingMediaKeys,
  );

  try {
    const editData = await createIfNoPendingEdit(causeId, async (tx) => {
      const edit = await tx.cause_edits.create({
        data: {
          original_cause_id: causeId,
          user_id: userId,
          title: causeData.title || "",
          category: causeData.category || "",
          goal:
            typeof causeData.goal === "string"
              ? Number.parseFloat(causeData.goal)
              : causeData.goal || 0,
          image: coverImageUrl,
          days_active: daysActive,
          start_date: causeData.startDate
            ? new Date(causeData.startDate)
            : null,
          end_date: causeData.endDate ? new Date(causeData.endDate) : null,
          multimedia: multimediaUrls,
          video_links: causeData.video_links || [],
          summary: causeData.summary || null,
          location,
          status: "pending",
        },
      });

      if (causeData.sections && causeData.sections.length > 0) {
        await tx.cause_edit_sections.createMany({
          data: causeData.sections.map((section) => ({
            cause_edit_id: edit.id,
            heading: section.heading,
            description: section.description,
          })),
        });
      }

      return edit;
    });
    if (!editData) throw new Error(PENDING_EDIT_MESSAGE);

    await notifyAdminsOfCauseSubmission(
      userId,
      causeData.title || "Cause Edit",
      "/dashboard/admin/causes",
    );
    warmCover(coverImageUrl);

    revalidatePath("/dashboard/causes");
    return editData;
  } catch (error) {
    console.error("Error saving cause edit:", error);
    throw error;
  }
}
<<<<<<< Updated upstream
=======

/**
 * List causes with filtering options
 */
async function queryCauses(options: CauseFilterOptions = {}): Promise<Cause[]> {
  const whereClause: Prisma.CauseWhereInput = {
    deleted_at: null,
    // Callable from the browser: only ever return public campaigns.
    status: "approved",
    compliance_paused: false,
    paused: false,
  };

  if (options.categories && options.categories.length > 0) {
    whereClause.category = { in: options.categories };
  } else if (options.category && options.category !== "all") {
    whereClause.category = options.category;
  }

  if (options.search && options.search.trim()) {
    const needle = options.search.trim();
    const ftsIds = await ftsCauseIds(needle);
    whereClause.OR = [
      { title: { contains: needle, mode: "insensitive" } },
      { description: { contains: needle, mode: "insensitive" } },
      ...(ftsIds ? [{ id: { in: ftsIds } }] : []),
    ];
  }

  if (options.location && options.location.trim()) {
    whereClause.location = {
      contains: options.location.trim(),
      mode: "insensitive",
    };
  }

  if (options.urgentOnly) {
    const sevenDaysFromNow = new Date();
    sevenDaysFromNow.setDate(sevenDaysFromNow.getDate() + 7);
    whereClause.end_date = { gt: new Date(), lte: sevenDaysFromNow };
  }

  const userFilter: Prisma.UserWhereInput = {};
  if (options.verifiedOnly) {
    userFilter.isVerified = true;
  }
  if (options.claimedOnly) {
    userFilter.email = { not: UNCLAIMED_OWNER_EMAIL };
  }
  if (options.verifiedOnly || options.claimedOnly) {
    whereClause.user = userFilter;
  }

  let orderByClause:
    | Prisma.CauseOrderByWithRelationInput
    | Prisma.CauseOrderByWithRelationInput[] = { createdAt: "desc" };

  switch (options.sortBy) {
    case "most-funded":
      orderByClause = [{ raised: "desc" }, { createdAt: "desc" }];
      break;
    case "ending-soon":
      orderByClause = { end_date: "asc" };
      break;
    case "latest":
      orderByClause = { createdAt: "desc" };
      break;
    case "recommended":
    default:
      orderByClause = { createdAt: "desc" };
      break;
  }

  const hasAmountRange =
    options.minAmountNeeded != null || options.maxAmountNeeded != null;
  const fetchTake =
    hasAmountRange && options.limit ? options.limit * 4 : options.limit;

  try {
    const data = await prisma.cause.findMany({
      where: whereClause,
      include: {
        user: {
          select: {
            fullName: true,
            profilePhoto: true,
            isVerified: true,
          },
        },
        _count: {
          select: {
            donations: { where: { status: "completed" } },
          },
        },
      },
      orderBy: orderByClause,
      skip: hasAmountRange ? undefined : options.offset,
      take: fetchTake,
    });

    let causes = data.map(({ _count, ...causeRow }) => ({
      ...mapPrismaToCause(causeRow),
      donors_count: _count?.donations ?? 0,
      profiles: causeRow.user
        ? {
            full_name: causeRow.user.fullName,
            profile_photo: causeRow.user.profilePhoto,
            is_verified: !!causeRow.user.isVerified,
          }
        : undefined,
    }));

    if (hasAmountRange) {
      causes = causes.filter((c) => {
        const needed = Number(c.goal || 0) - Number(c.raised || 0);
        if (options.minAmountNeeded != null && needed < options.minAmountNeeded)
          return false;
        if (options.maxAmountNeeded != null && needed > options.maxAmountNeeded)
          return false;
        return true;
      });
      const offset = options.offset || 0;
      causes = causes.slice(offset, offset + (options.limit || causes.length));
    }

    const result = causes.filter((c) => {
      if (c.status === "expired") return false;
      const now = new Date();
      if (c.end_date && new Date(c.end_date) < now) return false;
      return true;
    });

    return result;
  } catch (error) {
    console.error("Error listing causes:", error);
    throw error;
  }
}

const listCausesCached = unstable_cache(queryCauses, ["public-causes"], {
  revalidate: DISCOVER_CACHE_SECONDS,
  tags: [DISCOVER_CACHE_TAG],
});

export const listCauses = cache(async (options: CauseFilterOptions = {}) => {
  if (options.search?.trim()) return queryCauses(options);
  return listCausesCached(options);
});

/**
 * Count causes with filtering options
 */
async function buildCauseCountWhere(options: CauseFilterOptions) {
  let whereClause: any = {};

  whereClause.deleted_at = null;

  whereClause.OR = [{ end_date: null }, { end_date: { gt: new Date() } }];
  whereClause.status = "approved";
  whereClause.compliance_paused = false;
  whereClause.paused = false;

  if (options.categories && options.categories.length > 0) {
    whereClause.category = { in: options.categories };
  } else if (options.category && options.category !== "all") {
    whereClause.category = options.category;
  }

  if (options.search && options.search.trim()) {
    const needle = options.search.trim();
    const ftsIds = await ftsCauseIds(needle);
    whereClause.AND = [
      {
        OR: [
          { title: { contains: needle, mode: "insensitive" } },
          { description: { contains: needle, mode: "insensitive" } },
          ...(ftsIds ? [{ id: { in: ftsIds } }] : []),
        ],
      },
    ];
  }

  if (options.location && options.location.trim()) {
    whereClause.location = {
      contains: options.location.trim(),
      mode: "insensitive",
    };
  }

  if (options.urgentOnly) {
    const sevenDaysFromNow = new Date();
    sevenDaysFromNow.setDate(sevenDaysFromNow.getDate() + 7);
    whereClause.end_date = { gt: new Date(), lte: sevenDaysFromNow };
  }

  if (options.verifiedOnly) {
    whereClause.user = { isVerified: true };
  }

  if (options.claimedOnly) {
    whereClause.user = {
      ...whereClause.user,
      email: { not: UNCLAIMED_OWNER_EMAIL },
    };
  }

  return whereClause;
}

function hasAmountRangeFilter(options: CauseFilterOptions) {
  return options.minAmountNeeded != null || options.maxAmountNeeded != null;
}

function withinAmountRange(
  row: { goal: unknown; raised: unknown },
  options: CauseFilterOptions,
) {
  const needed = Number(row.goal || 0) - Number(row.raised || 0);
  if (options.minAmountNeeded != null && needed < options.minAmountNeeded)
    return false;
  if (options.maxAmountNeeded != null && needed > options.maxAmountNeeded)
    return false;
  return true;
}

export async function countCauses(
  options: CauseFilterOptions = {},
): Promise<number> {
  const whereClause = await buildCauseCountWhere(options);

  try {
    if (hasAmountRangeFilter(options)) {
      const rows = await prisma.cause.findMany({
        where: whereClause,
        select: { goal: true, raised: true },
      });
      return rows.filter((r) => withinAmountRange(r, options)).length;
    }

    const count = await prisma.cause.count({ where: whereClause });
    return count;
  } catch (error) {
    console.error("Error counting causes:", error);
    throw error;
  }
}

export async function countCausesByCategory(
  options: CauseFilterOptions = {},
): Promise<Record<string, number>> {
  const whereClause = await buildCauseCountWhere(options);
  const counts: Record<string, number> = {};

  try {
    if (hasAmountRangeFilter(options)) {
      const rows = await prisma.cause.findMany({
        where: whereClause,
        select: { category: true, goal: true, raised: true },
      });
      for (const row of rows) {
        if (!withinAmountRange(row, options)) continue;
        counts[row.category] = (counts[row.category] ?? 0) + 1;
      }
      return counts;
    }

    const groups = await prisma.cause.groupBy({
      by: ["category"],
      where: whereClause,
      _count: { _all: true },
    });
    for (const group of groups) {
      counts[group.category] = group._count._all;
    }
    return counts;
  } catch (error) {
    console.error("Error counting causes by category:", error);
    throw error;
  }
}

/**
 * Approve or reject a cause (admin function)
 */
export async function updateCauseStatus(
  causeId: string,
  status: "approved" | "rejected",
  rejectionReason?: string,
): Promise<Cause> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Not authenticated");

  const isAuthorized = await isAdminOrManager(user.id);
  if (!isAuthorized) throw new Error("Unauthorized");

  if (status === "approved") {
    const edit = await prisma.cause_edits.findFirst({
      where: { original_cause_id: causeId, status: "pending" },
      orderBy: { created_at: "desc" },
    });

    if (edit) {
      const location = await resolveCampaignLocation(edit.location);
      try {
        const updated = await prisma.$transaction(async (tx: any) => {
          const c = await tx.cause.update({
            where: { id: causeId },
            data: {
              title: edit.title,
              category: edit.category,
              goal: edit.goal,
              image: edit.image,
              daysActive: edit.days_active,
              start_date: edit.start_date || new Date(),
              end_date: edit.end_date,
              multimedia: edit.multimedia,
              videoLinks: edit.video_links,
              summary: edit.summary,
              location,
              status: "approved",
              paused: false,
              paused_at: null,
              updatedAt: new Date(),
            },
          });

          const editSections = await tx.cause_edit_sections.findMany({
            where: { cause_edit_id: edit.id },
          });

          if (editSections.length > 0) {
            await tx.cause_sections.deleteMany({
              where: { cause_id: causeId },
            });
            await tx.cause_sections.createMany({
              data: editSections.map((s: any) => ({
                cause_id: causeId,
                heading: s.heading,
                description: s.description,
              })),
            });
          }

          await tx.cause_edits.delete({ where: { id: edit.id } });
          return c;
        });

        revalidatePath("/dashboard/admin/causes");
        revalidateTag(DISCOVER_CACHE_TAG);
        return updated as unknown as Cause;
      } catch (updateError) {
        console.error("Error updating cause with approved edit:", updateError);
        throw updateError;
      }
    } else {
      try {
        const cause = await prisma.cause.findUnique({
          where: { id: causeId },
          select: { location: true },
        });
        await resolveCampaignLocation(cause?.location);

        const updated = await prisma.cause.update({
          where: { id: causeId },
          data: { status: "approved", updatedAt: new Date() },
        });
        revalidatePath("/dashboard/admin/causes");
        revalidateTag(DISCOVER_CACHE_TAG);
        return updated as unknown as Cause;
      } catch (updateError) {
        console.error("Error approving cause:", updateError);
        throw updateError;
      }
    }
  }

  if (status === "rejected") {
    try {
      const edit = await prisma.cause_edits.findFirst({
        where: { original_cause_id: causeId, status: "pending" },
        orderBy: { created_at: "desc" },
      });

      if (edit) {
        await prisma.cause_edits.update({
          where: { id: edit.id },
          data: { status: "rejected", rejection_reason: rejectionReason },
        });
      }

      const data = await prisma.cause.update({
        where: { id: causeId },
        data: {
          status: "rejected",
          rejectionReason: rejectionReason,
          updatedAt: new Date(),
        },
      });

      try {
        await sendCauseRejectedEmailForUser(data.userId, {
          causeName: data.title,
          rejectionReason,
          dashboardUrl:
            "https://www.refreeg.com/dashboard/causes?status=rejected",
        });
      } catch (emailError) {
        console.error("Error sending cause rejection email:", emailError);
      }

      revalidatePath("/dashboard/admin/causes");
      revalidateTag(DISCOVER_CACHE_TAG);
      return data as unknown as Cause;
    } catch (error) {
      console.error("Error updating cause status:", error);
      throw error;
    }
  }

  throw new Error(`Invalid status value: ${status}`);
}

/**
 * Locks a cause's detail page (still shown in listings): used for causes
 * missing real content instead of hiding them outright. Cleared
 * automatically when a submitted edit for the cause is approved, or
 * manually via unpauseCause.
 */
export async function pauseCause(causeId: string): Promise<void> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Not authenticated");
  if (!(await isAdminOrManager(user.id))) throw new Error("Unauthorized");

  await prisma.cause.update({
    where: { id: causeId },
    data: { paused: true, paused_at: new Date() },
  });
  revalidatePath("/dashboard/admin/causes");
  revalidateTag(DISCOVER_CACHE_TAG);
  revalidatePath("/causes");
}

export async function unpauseCause(causeId: string): Promise<void> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Not authenticated");
  if (!(await isAdminOrManager(user.id))) throw new Error("Unauthorized");

  await prisma.cause.update({
    where: { id: causeId },
    data: { paused: false, paused_at: null },
  });
  revalidatePath("/dashboard/admin/causes");
  revalidateTag(DISCOVER_CACHE_TAG);
  revalidatePath("/causes");
}

/**
 * Get all pending cause edits for admin review
 */
export async function getCauseEdits(): Promise<any[]> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      throw new Error("Not authenticated");
    }
    const authorized = await isAdminOrManager(user.id);
    if (!authorized) {
      throw new Error("Unauthorized: Admin or manager access required");
    }

    const data = await prisma.cause_edits.findMany({
      where: { status: "pending" },
      include: {
        user: { select: { fullName: true, email: true, profilePhoto: true } },
        sections: { select: { id: true, heading: true, description: true } },
      },
      orderBy: { created_at: "desc" },
    });

    return data.map((d: any) => ({
      ...d,
      profiles: d.user
        ? {
            full_name: d.user.fullName,
            email: d.user.email,
            profile_photo: d.user.profilePhoto,
          }
        : undefined,
      cause_edit_sections: d.sections,
    }));
  } catch (error) {
    console.error("Error fetching cause edits:", error);
    throw error;
  }
}

/**
 * Get all causes for a specific user
 */
export async function getUserCauses(userId: string): Promise<Cause[]> {
  try {
    const data = await prisma.cause.findMany({
      where: { userId: userId, deleted_at: null },
      orderBy: { createdAt: "desc" },
    });
    return data.map((d: any) => mapPrismaToCause(d));
  } catch (error) {
    console.error("Error fetching user causes:", error);
    throw error;
  }
}

export async function deleteCause(causeId: string): Promise<void> {
  const user = await getCurrentUser();
  if (!user?.id) throw new Error("Not authenticated");

  const cause = await prisma.cause.findUnique({
    where: { id: causeId },
    select: { userId: true, deleted_at: true },
  });
  if (!cause) throw new Error("Cause not found");
  if (cause.deleted_at) throw new Error("Campaign already removed");
  const isOwner = cause.userId === user.id;
  const isAdmin = !isOwner && (await isAdminOrManager(user.id));
  if (!isOwner && !isAdmin) {
    throw new Error("You can only delete your own campaigns");
  }

  try {
    await removeCause(causeId, {
      deletedBy: isOwner ? "owner" : "admin",
      deletedReason: isOwner ? "owner deleted campaign" : "admin removal",
    });
  } catch (error) {
    if (error instanceof CauseDeleteBlockedError) throw error;
    console.error("Error deleting cause:", error);
    throw new Error("Could not delete this campaign. Please try again.");
  }
  revalidatePath("/dashboard/causes");
}

export async function updateCauseTrustMetrics(
  causeId: string,
  metrics: {
    trust_score?: {
      impact: string;
      readability: string;
      transparency: string;
    };
    verified_status?: string;
  },
): Promise<void> {
  const user = await getCurrentUser();
  const isAdmin = user?.id ? await isAdminOrManager(user.id) : false;

  if (!isAdmin) {
    throw new Error("Unauthorized: Only admins can update trust metrics");
  }

  try {
    await prisma.cause.update({
      where: { id: causeId },
      data: {
        trust_score: metrics.trust_score || undefined,
        verified_status: metrics.verified_status,
        updatedAt: new Date(),
      },
    });

    revalidatePath("/dashboard/admin/causes");
    revalidateTag(DISCOVER_CACHE_TAG);
    revalidatePath(`/campaigns/${causeId}`);
  } catch (error) {
    console.error("Error updating trust metrics:", error);
    throw error;
  }
}

/**
 * Save a cause share to the database
 */
export async function saveCauseShare(
  causeId: string,
  userId?: string,
): Promise<void> {
  try {
    const updatedCause = await prisma.cause.update({
      where: { id: causeId },
      data: { shared: { increment: 1 } },
    });

    if (userId) {
      try {
        const { recordEventCore: recordEvent } =
          await import("@/lib/rewards/reward-core");
        await recordEvent({
          type: "share",
          userId,
          metadata: {
            cause_id: causeId,
          },
        });
      } catch (eventError) {
        console.error("Error recording share event:", eventError);
      }

      try {
        const { eventBus } = await import("@/lib/event-bus");
        eventBus.emit("share", {
          type: "share",
          data: {
            cause_id: causeId,
            user_id: userId,
          },
          timestamp: new Date().toISOString(),
        });
      } catch (e) {
        console.error("Error emitting share SSE:", e);
      }
    }
  } catch (error) {
    console.error("Error saving cause share:", error);
    throw error;
  }
}

/**
 * Record a cause share with user tracking
 */
export async function shareCause(
  causeId: string,
  userId: string,
): Promise<void> {
  await saveCauseShare(causeId, userId);
}

/**
 * Follow a campaign: requires authentication
 * Returns { error: 'unauthenticated' } if no session so the UI can show a login modal
 */
export async function followCampaign(
  causeId: string,
): Promise<{ data: null; error: string } | { data: any; error: null }> {
  const user = await getCurrentUser();

  if (!user) {
    return { data: null, error: "unauthenticated" };
  }

  const profile = await prisma.user.findUnique({
    where: { id: user.id },
    select: { email: true },
  });

  if (!profile?.email) {
    return { data: null, error: "No email found for your account." };
  }

  try {
    const data = await prisma.campaign_follows.upsert({
      where: {
        cause_id_email: {
          cause_id: causeId,
          email: profile.email,
        },
      },
      update: {},
      create: {
        cause_id: causeId,
        user_id: user.id,
        email: profile.email,
      },
    });

    return { data, error: null };
  } catch (error: any) {
    return { data: { already_following: true }, error: null };
  }
}
>>>>>>> Stashed changes
