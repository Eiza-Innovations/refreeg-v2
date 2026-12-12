"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ViewAllDonorsDialogProps } from "@/types/campaign-view-types";
import { DonorRow } from "./donor-row";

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
            <DonorRow key={donor.id} donor={donor} bordered />
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
