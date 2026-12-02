"use client";

import { useState } from "react";
import { BookmarkCheck, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  menuContentClass,
  selectItemClass,
} from "@/components/ui/field-styles";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DeleteSavedAudienceDialog } from "@/components/admin/email/delete-saved-audience-dialog";
import { useSavedAudiences } from "@/hooks/use-saved-audiences";
import { describeAudience } from "@/lib/email/audience-spec";
import type {
  SavedAudience,
  SavedAudienceMenuProps,
} from "@/types/email-audience-types";
import { Small } from "@/components/marketing/Typography";

export function SavedAudienceMenu({ onPick }: SavedAudienceMenuProps) {
  const { audiences, error } = useSavedAudiences();
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleting, setDeleting] = useState<SavedAudience | null>(null);

  return (
    <>
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>
          <Button variant="surface" size="sm" className="gap-2">
            <BookmarkCheck className="h-4 w-4" aria-hidden /> Saved audiences
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className={cn("w-80", menuContentClass)}
        >
          <DropdownMenuLabel>Use a saved audience</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {error ? (
            <Small className="block px-2 py-1.5 text-rust">{error}</Small>
          ) : audiences.length === 0 ? (
            <Small className="block px-2 py-1.5 text-ink/60">
              Nothing saved yet. Build an audience, then choose “Save audience”.
            </Small>
          ) : (
            audiences.map((audience) => (
              <DropdownMenuItem
                key={audience.id}
                className={cn(
                  "flex items-start justify-between gap-2",
                  selectItemClass,
                )}
                onSelect={() => onPick(audience.spec)}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {audience.name}
                  </span>
                  <span className="block truncate text-xs text-ink/60">
                    {describeAudience(audience.spec)}
                  </span>
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 shrink-0 text-ink/50 hover:bg-rust/10 hover:text-rust"
                  aria-label={`Delete ${audience.name}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    // The menu would otherwise stay open behind the dialog.
                    setMenuOpen(false);
                    setDeleting(audience);
                  }}
                  onKeyDown={(event) => event.stopPropagation()}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </DropdownMenuItem>
            ))
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <DeleteSavedAudienceDialog
        audience={deleting}
        onClose={() => setDeleting(null)}
      />
    </>
  );
}
