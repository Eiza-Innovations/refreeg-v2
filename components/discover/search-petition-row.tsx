import { Flag } from "lucide-react";
import { CommandItem } from "@/components/ui/command";
import { P, Small } from "@/components/marketing/Typography";
import { HighlightedText } from "@/components/discover/highlighted-text";
import type { SearchResultRowProps } from "@/types/discover-types";

export function SearchPetitionRow({
  item,
  query,
  onSelect,
}: SearchResultRowProps) {
  return (
    <CommandItem onSelect={onSelect} className="gap-3">
      <Flag className="h-4 w-4 text-amber" />
      <div className="min-w-0 flex-1">
        <P className="truncate text-sm md:text-sm font-medium">
          <HighlightedText text={item.title} query={query} />
        </P>
        <Small className="block truncate">
          {item.raised.toLocaleString()} of {item.goal.toLocaleString()}{" "}
          signatures
        </Small>
      </div>
    </CommandItem>
  );
}
