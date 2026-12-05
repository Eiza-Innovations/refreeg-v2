import dynamic from "next/dynamic";
import { ProofUploadDialog } from "@/components/proof/proof-upload-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import type { CampaignUpdatesProps } from "@/types/campaign-view-types";

const ProofTimeline = dynamic(
  () =>
    import("@/components/causes/proof-timeline").then(
      (mod) => mod.ProofTimeline,
    ),
  {
    loading: () => <Skeleton className="h-40 w-full rounded-xl" />,
  },
);

/** Approved proof, plus the post button when the viewer owns the campaign. */
export function CampaignUpdates({
  cause,
  updates,
  ownerPendingMilestones,
}: CampaignUpdatesProps) {
  return (
    <ProofTimeline
      updates={updates}
      action={
        ownerPendingMilestones && (
          <ProofUploadDialog
            causeId={cause.id}
            causeTitle={cause.title}
            pendingMilestones={ownerPendingMilestones}
          />
        )
      }
    />
  );
}
