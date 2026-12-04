"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command } from "@/components/ui/command";
import { useDiscoverSearch } from "@/hooks/use-discover-search";
import { DiscoverSearchResults } from "@/components/discover/discover-search-results";
import { Heading } from "@/components/marketing/Typography";

export default function DiscoverSearchPage() {
  const router = useRouter();
  const search = useDiscoverSearch();

  return (
    <div className="flex min-h-screen flex-col bg-cream">
      <div className="flex items-center gap-2 border-b border-ink/10 bg-surface px-2 py-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => router.back()}
          aria-label="Back"
          className="h-9 w-9 shrink-0 rounded-full text-ink hover:bg-ink/5 hover:text-ink"
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <Heading as="p" className="text-sm text-ink/70">
          Search Discover
        </Heading>
      </div>

      <Command
        shouldFilter={false}
        className="flex flex-1 flex-col overflow-hidden rounded-none bg-transparent"
      >
        <DiscoverSearchResults
          search={search}
          listClassName="max-h-none flex-1"
          autoFocus
        />
      </Command>
    </div>
  );
}
