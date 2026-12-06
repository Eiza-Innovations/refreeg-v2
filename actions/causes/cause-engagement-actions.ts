"use server";

import { prisma } from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";
import type { FollowCampaignResult } from "@/types";
import { getCurrentUser } from "../users/auth-actions";

/**
 * Follow a campaign: requires authentication.
 * Returns { error: 'unauthenticated' } if no session so the UI can show a login modal.
 */
export async function followCampaign(
  causeId: string,
): Promise<FollowCampaignResult> {
  if (!isUuid(causeId)) return { data: null, error: "Invalid campaign." };
  const user = await getCurrentUser();
  if (!user) return { data: null, error: "unauthenticated" };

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
        cause_id_email: { cause_id: causeId, email: profile.email },
      },
      update: {},
      create: { cause_id: causeId, user_id: user.id, email: profile.email },
    });
    return { data, error: null };
  } catch {
    return { data: { already_following: true }, error: null };
  }
}
