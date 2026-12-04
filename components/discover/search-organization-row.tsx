import { BadgeCheck, Building2 } from "lucide-react";
import { CommandItem } from "@/components/ui/command";
import { HighlightedText } from "@/components/discover/highlighted-text";
import type { SearchOrganizationRowProps } from "@/types/discover-types";

export function SearchOrganizationRow({
  org,
  query,
  onSelect,
}: SearchOrganizationRowProps) {
  return (
    <CommandItem onSelect={onSelect} className="gap-3">
      <Building2 className="h-4 w-4 text-ink/60" />
      <span className="flex-1 truncate">
        <HighlightedText text={org.name} query={query} />
      </span>
      {org.isVerified && <BadgeCheck className="h-4 w-4 text-blue-accent" />}
    </CommandItem>
  );
}
