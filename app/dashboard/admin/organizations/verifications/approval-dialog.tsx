"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { VerificationApprovalDialogProps } from "@/types/organization-types";

export function ApprovalDialog({
  submission,
  onClose,
  onConfirm,
}: VerificationApprovalDialogProps) {
  return (
    <AlertDialog
      open={!!submission}
      onOpenChange={(open) => !open && onClose()}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Approve {submission?.organizationName}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            The organisation and its team will be able to create campaigns and
            add payout accounts.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>
            Approve organisation
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
