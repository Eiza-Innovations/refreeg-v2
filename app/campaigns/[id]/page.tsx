import { notFound, redirect } from "next/navigation";
import { getCause } from "@/actions/causes/cause-actions";
import { auth } from "@/lib/auth/auth";
import { getProfile } from "@/actions/users/profile-actions";
import { listDonationsForCause } from "@/actions/donations/donation-actions";
import { listCommentsForCause } from "@/actions/causes/comment-actions";
import { listApprovedProofUpdates } from "@/lib/causes/proof-updates";
import {
  listOpenProofRequirements,
  pendingMilestonesFor,
} from "@/lib/causes/proof-compliance";
import CampaignQualityLab from "@/app/campaign/_components/campaign-quality-lab";
import { causePublicPath } from "@/lib/causes/slug";
import { CausePausedNotice } from "@/components/causes/CausePausedNotice";
import { isAdminOrManager } from "@/actions/admin/role-actions";
import { FunnelStepBeacon } from "@/components/causes/FunnelStepBeacon";
import { isUuid } from "@/lib/uuid";

import { Metadata } from "next";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const cause = await getCause(id);

  if (!cause) {
    return {
      title: "Cause Not Found",
    };
  }

  return {
    title: cause.title,
    description: cause.description?.substring(0, 160),
    openGraph: {
      title: cause.title,
      description: cause.description?.substring(0, 160),
      images: cause.image ? [{ url: cause.image }] : [],
    },
  };
}

export default async function CauseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const cause = await getCause(id);

  if (!cause) {
    notFound();
  }

  if (isUuid(id) && cause.slug) {
    redirect(causePublicPath(cause));
  }

  const [donors, comments, session, proofUpdates] = await Promise.all([
    listDonationsForCause(cause.id),
    listCommentsForCause(cause.id),
    auth(),
    listApprovedProofUpdates(cause.id),
  ]);

  const user = session?.user;

  const isOwner = user?.id === cause.user_id;
  if (cause.status === "removed" && !isOwner) {
    const isAdmin = user?.id
      ? await isAdminOrManager(user.id as string)
      : false;
    if (!isAdmin) return <CausePausedNotice title={cause.title} removed />;
  }
  if (cause.paused && !isOwner) {
    const isAdmin = user?.id
      ? await isAdminOrManager(user.id as string)
      : false;
    if (!isAdmin) {
      return <CausePausedNotice title={cause.title} />;
    }
  }

  const ownerPendingMilestones =
    isOwner && cause.status === "approved"
      ? pendingMilestonesFor(
          await listOpenProofRequirements(cause.user_id),
          cause.id,
        )
      : undefined;

  const [myprofile, creatorProfile] = await Promise.all([
    user ? getProfile(user.id as string) : Promise.resolve(undefined),
    getProfile(cause.user_id),
  ]);

  const profile = {
    email: myprofile?.email || "",
    name: myprofile?.full_name || "",
    id: myprofile?.id || "",
    subaccount: myprofile?.sub_account_code || "",
  };

  return (
    <>
      <FunnelStepBeacon causeId={cause.id} step="view" />
      <CampaignQualityLab
        cause={cause}
        donors={donors}
        comments={comments}
        profile={profile}
        creatorHasWallet={!!creatorProfile?.solana_wallet}
        currentUserId={user?.id}
        proofUpdates={proofUpdates}
        ownerPendingMilestones={ownerPendingMilestones}
      />
    </>
  );
}
