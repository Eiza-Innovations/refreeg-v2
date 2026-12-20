"use client";

import { Dialog, DialogContent } from "@/components/ui/dialog";
import { BankAccountFields } from "@/components/profile/BankAccountFields";
import type { BankProfile } from "@/types/payout-types";
import { dialogClass } from "./bank-account.shared";

export function BankAccountDialog({
  open,
  mode,
  profile,
  userId,
  businessEmail,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  mode: "create" | "edit";
  profile: BankProfile;
  userId: string;
  businessEmail: string;
  onOpenChange: (open: boolean) => void;
  onSaved: (account: BankProfile) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-design-dialog
        overlayClassName="bg-ink/40"
        className={dialogClass}
      >
        {open ? (
          <BankAccountFields
            key={`${mode}-${profile.account_number ?? "new"}`}
            mode={mode}
            profile={profile}
            userId={userId}
            businessEmail={businessEmail}
            onSaved={onSaved}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
