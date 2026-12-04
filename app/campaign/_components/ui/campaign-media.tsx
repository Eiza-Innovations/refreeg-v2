import dynamic from "next/dynamic";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import type { CampaignCauseProps } from "@/types/campaign-view-types";

const MultimediaCarousel = dynamic(
  () => import("@/components/marketing/MultimediaCarousel"),
  {
    loading: () => <Skeleton className="h-64 w-full rounded-xl" />,
  },
);

export function CampaignMedia({ cause }: CampaignCauseProps) {
  const media = [...(cause.multimedia || []), ...(cause.video_links || [])];

  if (media.length === 0 && !cause.image) {
    return (
      <EmptyState
        className="h-64 justify-center rounded-2xl border-hairline bg-bone"
        title="No media available"
      />
    );
  }

  return (
    <MultimediaCarousel
      media={media}
      coverImage={cause.image || undefined}
      title={cause.title}
    />
  );
}
