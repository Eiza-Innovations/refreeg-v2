"use client";

import { useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useRouter } from "nextjs-toploader/app";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Small } from "@/components/marketing/Typography";
import { cn } from "@/lib/utils";
import {
  userJoinedFilterOptions,
  userKycFilterOptions,
  userRoleFilterOptions,
  userStatusFilterOptions,
} from "@/lib/options/admin-user.options";
import {
  adminUserFiltersSchema,
  type AdminUserFilters,
} from "@/lib/schemas/admin-user-filters.schema";

const FIELDS = [
  { key: "status", label: "Status", options: userStatusFilterOptions },
  { key: "role", label: "Role", options: userRoleFilterOptions },
  { key: "joined", label: "Joined", options: userJoinedFilterOptions },
  { key: "kyc", label: "KYC", options: userKycFilterOptions },
] as const;

// Every key falls back to "all".
const ALL_CLEAR = adminUserFiltersSchema.parse({});

/** Filter popover for the admin users table. Picks stay a draft until Apply, which writes them to the URL and returns to page 1. */
export function UserFilters({ filters }: { filters: AdminUserFilters }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<AdminUserFilters>(filters);
  const activeCount = FIELDS.filter(({ key }) => filters[key] !== "all").length;
  const draftChanged = FIELDS.some(({ key }) => draft[key] !== filters[key]);

  const setDraftField = (key: keyof AdminUserFilters, value: string) =>
    setDraft((current) => ({ ...current, [key]: value }));

  // Each opening starts from what the table is showing now.
  const handleOpenChange = (next: boolean) => {
    if (next) setDraft(filters);
    setOpen(next);
  };

  const apply = () => {
    const params = new URLSearchParams(searchParams.toString());
    for (const { key } of FIELDS) {
      if (draft[key] === "all") params.delete(key);
      else params.set(key, draft[key]);
    }
    params.delete("page");
    router.push(`${pathname}?${params.toString()}`, { scroll: false });
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="surface" size="sm" className="gap-2">
          <SlidersHorizontal className="h-4 w-4" />
          Filters
          {activeCount > 0 && (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1.5 text-[11px] font-semibold text-ink-foreground">
              {activeCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[22rem] space-y-4 rounded-xl border-hairline bg-surface p-4 text-ink shadow-elevated"
      >
        <div className="flex items-center justify-between">
          <Small className="font-semibold text-ink">Filter users</Small>
          <Button
            variant="bare"
            size="sm"
            onClick={() => setDraft(ALL_CLEAR)}
            className="h-auto p-0 text-xs font-medium text-blue-accent hover:underline"
          >
            Reset
          </Button>
        </div>
        {FIELDS.map(({ key, label, options }) => (
          <div key={key} role="group" aria-label={label} className="space-y-2">
            <Eyebrow className="block">{label}</Eyebrow>
            <div className="flex flex-wrap gap-1.5">
              {options.map((option) => {
                const selected = draft[key] === option.value;
                return (
                  <Button
                    key={option.value}
                    variant="bare"
                    size="sm"
                    aria-pressed={selected}
                    onClick={() => setDraftField(key, option.value)}
                    className={cn(
                      "h-auto rounded-full border px-3 py-1.5 text-xs font-medium",
                      selected
                        ? "border-ink bg-ink text-ink-foreground"
                        : "border-hairline bg-surface text-ink/70 hover:border-ink/40 hover:text-ink",
                    )}
                  >
                    {option.label}
                  </Button>
                );
              })}
            </div>
          </div>
        ))}
        <div className="flex justify-end gap-2 border-t border-hairline pt-3">
          <Button variant="surface" size="sm" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="ink"
            size="sm"
            onClick={apply}
            disabled={!draftChanged}
          >
            Apply
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
