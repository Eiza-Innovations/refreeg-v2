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
import {
  dialogCancelClass,
  dialogContentClass,
  dialogPrimaryClass,
} from "@/components/ui/field-styles";
import { peopleLabel } from "@/lib/email/people-label";
import type { ConfirmSendDialogProps } from "@/types/email-types";

export function ConfirmSendDialog({
  open,
  reach,
  audienceLabel,
  scheduledFor,
  pending,
  onConfirm,
  onClose,
}: ConfirmSendDialogProps) {
  const people = reach === null ? audienceLabel : peopleLabel(reach);
  const audience =
    audienceLabel.charAt(0).toLowerCase() + audienceLabel.slice(1);

  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onClose()}>
      <AlertDialogContent className={dialogContentClass}>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {scheduledFor ? `Schedule for ${people}?` : `Send to ${people}?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {scheduledFor
              ? `It goes out ${scheduledFor} to ${audience}.`
              : `It goes out now to ${audience}.`}{" "}
            Emails cannot be recalled once they are sent.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className={dialogCancelClass} disabled={pending}>
            Go back
          </AlertDialogCancel>
          <AlertDialogAction
            className={dialogPrimaryClass}
            disabled={pending}
            onClick={(event) => {
              event.preventDefault();
              onConfirm();
            }}
          >
            {pending ? "Sending…" : scheduledFor ? "Schedule" : "Send now"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
