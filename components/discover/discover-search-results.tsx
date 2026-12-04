"use client";

import { Loader2 } from "lucide-react";
import {
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { FieldError } from "@/components/ui/field-error";
import { cn } from "@/lib/utils";
import { SearchCampaignRow } from "@/components/discover/search-campaign-row";
import { SearchPetitionRow } from "@/components/discover/search-petition-row";
import { SearchOrganizationRow } from "@/components/discover/search-organization-row";
import type { DiscoverSearchResultsProps } from "@/types/discover-types";

export function DiscoverSearchResults({
  search,
  inputPlaceholder = "Search campaigns, petitions, organisations…",
  autoFocus,
  listClassName,
  hideInput = false,
}: DiscoverSearchResultsProps) {
  const {
    query,
    setQuery,
    loading,
    results,
    error,
    goToFullResults,
    selectCause,
    selectPetition,
    selectOrg,
  } = search;

  return (
    <>
      {!hideInput && (
        <CommandInput
          placeholder={inputPlaceholder}
          value={query}
          onValueChange={setQuery}
          autoFocus={autoFocus}
        />
      )}
      <CommandList
        className={cn(
          "[&_[cmdk-item][data-selected=true]]:bg-bone [&_[cmdk-item][data-selected=true]]:text-ink",
          listClassName,
        )}
      >
        {query.trim() && loading && (
          <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            Searching…
          </div>
        )}

        {query.trim() && !loading && (
          <FieldError message={error} className="px-4 py-4 text-center" />
        )}

        {query.trim() && !loading && results && (
          <>
            {results.totalCount === 0 && (
              <CommandEmpty>No matches for “{query}”.</CommandEmpty>
            )}

            {results.campaigns.length > 0 && (
              <CommandGroup heading="Campaigns">
                {results.campaigns.map((item) => (
                  <SearchCampaignRow
                    key={item.id}
                    item={item}
                    query={query}
                    onSelect={() => selectCause(item.id)}
                  />
                ))}
              </CommandGroup>
            )}

            {results.petitions.length > 0 && (
              <CommandGroup heading="Petitions">
                {results.petitions.map((item) => (
                  <SearchPetitionRow
                    key={item.id}
                    item={item}
                    query={query}
                    onSelect={() => selectPetition(item.id)}
                  />
                ))}
              </CommandGroup>
            )}

            {results.organizations.length > 0 && (
              <CommandGroup heading="Organisations">
                {results.organizations.map((org) => (
                  <SearchOrganizationRow
                    key={org.id}
                    org={org}
                    query={query}
                    onSelect={() => selectOrg(org)}
                  />
                ))}
              </CommandGroup>
            )}

            {results.totalCount > 0 && (
              <>
                <CommandSeparator />
                <CommandItem onSelect={() => goToFullResults(query)}>
                  See all {results.totalCount} results
                </CommandItem>
              </>
            )}
          </>
        )}
      </CommandList>
    </>
  );
}
