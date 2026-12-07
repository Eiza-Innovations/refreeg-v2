import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "nextjs-toploader/app";
import { useDebounce } from "@/hooks/use-debounce";
import { DISCOVER_SEARCH_MAX_LENGTH } from "@/lib/causes/discover-constants";
import {
  causeToDiscoverItem,
  petitionToDiscoverItem,
} from "@/lib/causes/discover-helpers";
import { causePublicPath } from "@/lib/causes/slug";
import type {
  DiscoverItem,
  DiscoverSearchRecords,
  DiscoverSearchResponse,
  OrgResult,
} from "@/types/discover-types";

const SEARCH_DEBOUNCE_MS = 300;

async function fetchSearch(
  query: string,
  signal: AbortSignal,
): Promise<DiscoverSearchRecords> {
  const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`, {
    signal,
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error);
  return body;
}

function toSearchResults(
  records: DiscoverSearchRecords,
): DiscoverSearchResponse {
  return {
    ...records,
    campaigns: records.campaigns.map(causeToDiscoverItem),
    petitions: records.petitions.map(petitionToDiscoverItem),
  };
}

export function useDiscoverSearch({
  onNavigate,
}: {
  onNavigate?: () => void;
} = {}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebounce(query, SEARCH_DEBOUNCE_MS);
  const term = debouncedQuery.trim().slice(0, DISCOVER_SEARCH_MAX_LENGTH);

  // Not cached: results are only shown while the user is typing.
  const search = useQuery({
    queryKey: ["discover-search", term],
    queryFn: ({ signal }) => fetchSearch(term, signal),
    select: toSearchResults,
    enabled: !!term,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const goToFullResults = (q: string) => {
    onNavigate?.();
    router.push(`/causes?q=${encodeURIComponent(q)}`);
  };

  const selectCause = (cause: Pick<DiscoverItem, "id" | "slug">) => {
    onNavigate?.();
    router.push(causePublicPath(cause));
  };

  const selectPetition = (id: string) => {
    onNavigate?.();
    router.push(`/petitions/${id}`);
  };

  const selectOrg = (org: OrgResult) => {
    onNavigate?.();
    if (org.username) router.push(`/${org.username}`);
  };

  return {
    query,
    setQuery,
    loading: search.isFetching,
    results: search.data ?? null,
    error: search.error?.message,
    goToFullResults,
    selectCause,
    selectPetition,
    selectOrg,
  };
}
