import Image from "next/image";
import { CommandItem } from "@/components/ui/command";
import { P, Small } from "@/components/marketing/Typography";
import { HighlightedText } from "@/components/discover/highlighted-text";
import { getMediaUrl } from "@/lib/s3/media";
import type { SearchResultRowProps } from "@/types/discover-types";

/** The row used for campaign hits. */
export function SearchCampaignRow({
  item,
  query,
  onSelect,
}: SearchResultRowProps) {
  return (
    <CommandItem onSelect={onSelect} className="gap-3">
      <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded-md bg-cream-muted">
        {item.image && (
          <Image
            src={getMediaUrl(item.image) || "/icons/placeholder.svg"}
            alt=""
            fill
            className="object-cover"
            unoptimized
          />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <P className="truncate text-sm md:text-sm font-medium">
          <HighlightedText text={item.title} query={query} />
        </P>
        <Small className="block truncate">
          {item.orgName} · {item.percent}% funded
          {item.urgent ? " · Urgent" : ""}
        </Small>
      </div>
    </CommandItem>
  );
}
