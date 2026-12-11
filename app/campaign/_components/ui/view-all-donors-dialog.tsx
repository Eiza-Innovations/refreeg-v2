"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Span } from "@/components/marketing/Typography";
import type { ViewAllDonorsDialogProps } from "@/types/campaign-view-types";

/** Modal listing all campaign donors so expanding never stretches the sidebar. */
export function ViewAllDonorsDialog({
  open,
  onOpenChange,
  donors,
}: ViewAllDonorsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>All donors ({donors.length})</DialogTitle>
          <DialogDescription>
            Recent contributions supporting this campaign.
          </DialogDescription>
        </DialogHeader>
        <div className="mt-2 max-h-[60vh] space-y-3 overflow-y-auto pr-1">
          {donors.map((donor) => (
            <div
              key={donor.id}
              className="flex items-center justify-between border-b border-hairline pb-2.5 last:border-b-0 last:pb-0"
            >
              <Span className="truncate pr-3 text-sm text-ink/80">
                {donor.name || "Anonymous"}
              </Span>
              <Span className="shrink-0 text-sm font-medium tabular-nums text-forest">
                ₦{Number(donor.amount || 0).toLocaleString()}
              </Span>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
