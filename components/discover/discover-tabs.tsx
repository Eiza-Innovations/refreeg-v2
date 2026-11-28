"use client";

import { cn } from "@/lib/utils";
import { DISCOVER_TABS } from "@/lib/causes/discover-constants";
import type { DiscoverFilters, DiscoverSort } from "@/types/discover-types";

export type DiscoverTab = (typeof DISCOVER_TABS)[number]["id"];

export function presetForTab(tab: DiscoverTab): {
  filters: Partial<DiscoverFilters>;
  sortBy: DiscoverSort;
} {
  switch (tab) {
    case "urgent":
      return {
        filters: { urgentOnly: true, includeType: "all" },
        sortBy: "most-urgent",
      };
    case "closing-soon":
      return {
        filters: { urgentOnly: true, includeType: "all" },
        sortBy: "closing-soonest",
      };
    case "petitions":
      return {
        filters: { urgentOnly: false, includeType: "petitions" },
        sortBy: "newest",
      };
    case "new":
      return {
        filters: { urgentOnly: false, includeType: "all" },
        sortBy: "newest",
      };
    case "for-you":
      return {
        filters: { urgentOnly: false, includeType: "all" },
        sortBy: "closest-to-goal",
      };
    case "all":
    default:
      return {
        filters: { urgentOnly: false, includeType: "all" },
        sortBy: "newest",
      };
  }
}

export function DiscoverTabs({
  active,
  onChange,
}: {
  active: DiscoverTab;
  onChange: (tab: DiscoverTab) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {DISCOVER_TABS.map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => onChange(tab.id)}
          className={cn(
            "rounded-full border px-4 py-2 text-sm font-medium transition-colors",
            active === tab.id
              ? "border-ink bg-ink text-ink-foreground"
              : "border-ink/15 bg-cream text-ink/70 hover:bg-ink/5",
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
