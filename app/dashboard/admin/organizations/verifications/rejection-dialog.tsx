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
import { buttonVariants } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useValidator } from "@/hooks/use-validator";
import { organizationReviewSchema } from "@/lib/schemas/organization-review.schema";
import type { VerificationRejectionDialogProps } from "@/types/organization-types";

export function RejectionDialog({
  submission,
  isPending,
  error,
  onClose,
  onConfirm,
}: VerificationRejectionDialogProps) {
  const [note, setNote] = useState("");
  const { errors, validate } = useValidator({
    // The id is supplied by the caller; only the note is typed here.
    store: { id: "pending", decision: "reject", note },
    schema: organizationReviewSchema,
  });

  return (
    <AlertDialog
      open={!!submission}
      onOpenChange={(open) => !open && onClose()}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Reject {submission?.organizationName}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            The organisation will be asked to upload their documents again. Add
            a note so they know what to fix.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Label htmlFor="rejection-note">
          Note for the organisation (required)
        </Label>
        <Textarea
          id="rejection-note"
          rows={3}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <FieldError message={errors.note || error} />
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            className={buttonVariants({ variant: "rust" })}
            disabled={isPending}
            onClick={(event) => {
              event.preventDefault();
              if (validate()) onConfirm(note);
            }}
          >
            Reject submission
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
