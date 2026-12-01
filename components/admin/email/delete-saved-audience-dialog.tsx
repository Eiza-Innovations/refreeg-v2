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
import { useDeleteSavedAudience } from "@/hooks/use-saved-audiences";
import type { DeleteSavedAudienceDialogProps } from "@/types/email-audience-types";

export function DeleteSavedAudienceDialog({
  audience,
  onClose,
}: DeleteSavedAudienceDialogProps) {
  const [error, setError] = useState<string | null>(null);
  const remove = useDeleteSavedAudience();

  const close = () => {
    setError(null);
    onClose();
  };

  const handleConfirm = () => {
    if (!audience || remove.isPending) return;
    remove.mutate(audience.id, {
      onSuccess: (result) =>
        result.success ? close() : setError(result.error ?? null),
      onError: (failure) => setError(failure.message),
    });
  };

  return (
    <AlertDialog open={!!audience} onOpenChange={(next) => !next && close()}>
      <AlertDialogContent className={dialogContentClass}>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this saved audience?</AlertDialogTitle>
          <AlertDialogDescription>
            “{audience?.name}” will be removed from the list. Announcements that
            already used it are not affected, and this can’t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FieldError message={error ?? undefined} />
        <AlertDialogFooter>
          <AlertDialogCancel
            className={dialogCancelClass}
            disabled={remove.isPending}
          >
            Keep it
          </AlertDialogCancel>
          <AlertDialogAction
            className={dialogDestructiveClass}
            disabled={remove.isPending}
            onClick={(event) => {
              event.preventDefault();
              handleConfirm();
            }}
          >
            {remove.isPending ? "Deleting…" : "Delete audience"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
