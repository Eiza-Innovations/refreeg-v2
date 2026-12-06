"use server";

import { cache } from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { isAdminOrManager } from "@/lib/auth/admin-auth";
import { mapPrismaToCause } from "@/lib/causes/map-cause";
import { isUuid } from "@/lib/uuid";
import type { CauseWithUser } from "@/types";
import { getCurrentUser } from "../users/auth-actions";

const causeDetailInclude = {
  user: {
    select: {
      fullName: true,
      email: true,
      username: true,
      subAccountCode: true,
      profilePhoto: true,
      isVerified: true,
    },
  },
  sections: {
    select: { id: true, heading: true, description: true },
    orderBy: { id: "asc" },
  },
} as const;

export async function getQuickDonateProps(causeId: string) {
  const { getProfile } = await import("../users/profile-actions");
  const cause = await getCause(causeId);
  if (!cause) return null;

  const user = await getCurrentUser();
  const profile = user ? await getProfile(user.id) : null;

  return {
    causeId: cause.id,
    causeSlug: cause.slug ?? null,
    causeTitle: cause.title,
    causeImage: cause.image ?? null,
    causeMultimedia: cause.multimedia ?? [],
    goal: cause.goal,
    raised: cause.raised,
    subaccount: cause.user?.sub_account_code ?? undefined,
    orgName: cause.user?.name || "RefreeG campaign",
    orgVerified: !!cause.user?.is_verified,
    defaultName: profile?.display_name || profile?.full_name || "",
    defaultEmail: profile?.email ?? "",
    defaultAnonymous: profile?.donation_preference === "anonymous",
    userId: user?.id,

    paused: !!cause.paused,
  };
}

async function getCauseUncached(
  causeId: string,
): Promise<CauseWithUser | null> {
  if (!causeId?.trim()) return null;
  const user = await getCurrentUser();

  const data = await prisma.cause.findUnique({
    where: isUuid(causeId) ? { id: causeId } : { slug: causeId },
    include: causeDetailInclude,
  });
  if (!data) return null;

  const isAdmin = user?.id ? await isAdminOrManager(user.id) : false;

  if (data.deleted_at && !isAdmin) {
    redirect("/");
    return null;
  }

  if (
    (data.status === "pending" ||
      data.status === "rejected" ||
      data.compliance_paused) &&
    user?.id !== data.userId &&
    !isAdmin
  ) {
    redirect("/");
    return null;
  }

  let isFollowing = false;
  if (user?.id) {
    const followData = await prisma.campaign_follows.findFirst({
      where: { cause_id: data.id, user_id: user.id },
      select: { id: true },
    });
    isFollowing = !!followData;
  }

  return {
    ...mapPrismaToCause(data),
    user: {
      name: data.user?.fullName || "Anonymous",
      email: data.user?.email || "",
      username: data.user?.username || null,
      sub_account_code: data.user?.subAccountCode || "",
      profile_photo: data.user?.profilePhoto || null,
      is_verified: !!data.user?.isVerified,
    },
    sections: data.sections || [],
    multimedia: data.multimedia || [],
    video_links: data.videoLinks || [],
    trust_score: data.trust_score || {
      impact: "B+",
      readability: "A",
      transparency: "High",
    },
    verified_status: data.verified_status || "pending",
    summary: data.summary || null,
    location: data.location || null,
    faqs: data.faqs || [],
    isFollowing,
  } as unknown as CauseWithUser;
}

export const getCause = cache(getCauseUncached);
