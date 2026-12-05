import Image from "next/image";
import Link from "next/link";
import { Span } from "@/components/marketing/Typography";
import { getMediaUrl, isProxyMediaUrl } from "@/lib/s3/media";
import type { CampaignStoryProps } from "@/types/campaign-view-types";

/** Creator, category and date above the story. */
export function CampaignByline({ cause, formattedDate }: CampaignStoryProps) {
  const photo = cause.user.profile_photo
    ? getMediaUrl(cause.user.profile_photo) || "/placeholder-user.jpg"
    : null;

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-ink/60">
      <Link
        href={`/${cause.user.username}`}
        className="flex items-center gap-2 font-semibold text-ink hover:text-forest"
      >
        {photo ? (
          <Image
            src={photo}
            alt={cause.user.name}
            width={24}
            height={24}
            className="h-6 w-6 rounded-full object-cover"
            unoptimized={isProxyMediaUrl(photo)}
          />
        ) : (
          <Span className="flex h-6 w-6 items-center justify-center rounded-full bg-ink text-[9px] text-ink-foreground">
            {cause.user.name.slice(0, 1)}
          </Span>
        )}
        {cause.user.name}
      </Link>
      <Span className="text-hairline">•</Span>
      <Span className="capitalize text-ink/60">{cause.category}</Span>
      <Span className="text-hairline">•</Span>
      <Span className="text-ink/60">{formattedDate}</Span>
    </div>
  );
}
