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
import { FieldError } from "@/components/ui/field-error";
import type { VerificationApprovalDialogProps } from "@/types/organization-types";

export function ApprovalDialog({
  submission,
  isPending,
  error,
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
        <FieldError message={error} />
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={isPending}
            onClick={(event) => {
              // Stays open until the review succeeds.
              event.preventDefault();
              onConfirm();
            }}
          >
            Approve organisation
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
