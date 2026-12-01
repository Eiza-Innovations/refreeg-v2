"use client";

import { useState } from "react";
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
import {
  dialogCancelClass,
  dialogContentClass,
  dialogDestructiveClass,
} from "@/components/ui/field-styles";
import { useCancelAnnouncement } from "@/hooks/use-email-admin";
import type { CancelAnnouncementDialogProps } from "@/types/email-types";

export function CancelAnnouncementDialog({
  announcement,
  onClose,
}: CancelAnnouncementDialogProps) {
  const [error, setError] = useState<string | null>(null);
  const cancel = useCancelAnnouncement();

  const close = () => {
    setError(null);
    onClose();
  };

  const handleConfirm = () => {
    if (!announcement || cancel.isPending) return;
    cancel.mutate(announcement.id, {
      onSuccess: (result) =>
        result.success ? close() : setError(result.error ?? null),
      onError: (failure) => setError(failure.message),
    });
  };

  return (
    <AlertDialog
      open={!!announcement}
      onOpenChange={(next) => !next && close()}
    >
      <AlertDialogContent className={dialogContentClass}>
        <AlertDialogHeader>
          <AlertDialogTitle>Cancel this announcement?</AlertDialogTitle>
          <AlertDialogDescription>
            “{announcement?.title}” will not be sent. It stays in History as
            cancelled, and this can’t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FieldError message={error ?? undefined} />
        <AlertDialogFooter>
          <AlertDialogCancel
            className={dialogCancelClass}
            disabled={cancel.isPending}
          >
            Keep it
          </AlertDialogCancel>
          <AlertDialogAction
            className={dialogDestructiveClass}
            disabled={cancel.isPending}
            onClick={(event) => {
              event.preventDefault();
              handleConfirm();
            }}
          >
            {cancel.isPending ? "Cancelling…" : "Cancel announcement"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
