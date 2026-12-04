import { P } from "@/components/marketing/Typography";
import { Eyebrow } from "@/components/ui/eyebrow";
import type { CampaignStoryProps } from "@/types/campaign-view-types";
import { CampaignByline } from "./campaign-byline";
import { CollapsibleStoryText, StorySections } from "./story-sections";

function storyBody({ sections, description }: CampaignStoryProps["cause"]) {
  if (sections?.length) return <StorySections sections={sections} />;
  if (description) return <CollapsibleStoryText text={description} />;
  return (
    <P className="text-ink/60 md:text-sm">
      No story yet. The campaign creator can add the full context and plan here.
    </P>
  );
}

export function CampaignStory({ cause, formattedDate }: CampaignStoryProps) {
  return (
    <div className="rounded-2xl border border-hairline bg-surface p-4 text-sm text-ink/80 sm:rounded-[20px] sm:p-7">
      <Eyebrow>The story</Eyebrow>
      <div className="mt-5 space-y-5">
        <CampaignByline cause={cause} formattedDate={formattedDate} />
        {storyBody(cause)}
      </div>
    </div>
  );
}
