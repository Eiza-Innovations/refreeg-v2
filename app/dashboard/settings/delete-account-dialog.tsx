"use client";

import { useMutation } from "@tanstack/react-query";
import type { MouseEvent } from "react";
import { signOut } from "next-auth/react";
import { deleteUserAccount } from "@/actions/users/user-actions";
import { Span } from "@/components/marketing/Typography";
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
import { toast } from "@/hooks/use-toast";
import type { DeleteAccountDialogProps } from "@/types/settings-types";

export function DeleteAccountDialog({
  email,
  open,
  onOpenChange,
}: DeleteAccountDialogProps) {
  const remove = useMutation({
    mutationFn: () => deleteUserAccount(),
    onSuccess: async ({ error }) => {
      if (error) return;
      toast({
        title: "Account deleted",
        description:
          "Your account and personal data have been permanently deleted.",
      });
      await signOut({ redirect: false });
      window.location.assign("/");
    },
  });

  const handleOpenChange = (next: boolean) => {
    if (remove.isPending) return;
    if (!next) remove.reset();
    onOpenChange(next);
  };

  const handleConfirm = (event: MouseEvent<HTMLButtonElement>) => {
    // Keep the dialog open until the delete settles, so its error shows here.
    event.preventDefault();
    if (remove.isPending) return;
    remove.mutate();
  };

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent className={dialogContentClass}>
        <AlertDialogHeader>
          <AlertDialogTitle className="font-fraunces text-2xl font-semibold text-ink">
            Close this account?
          </AlertDialogTitle>
          <AlertDialogDescription className="text-ink/70">
            This permanently deletes{" "}
            {email ? (
              <Span className="font-medium text-ink">{email}</Span>
            ) : (
              "your account"
            )}
            , its personal data, KYC documents, and sign-in details. Payment
            records stay, anonymized. This can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FieldError message={remove.data?.error ?? remove.error?.message} />
        <AlertDialogFooter>
          <AlertDialogCancel
            className={dialogCancelClass}
            disabled={remove.isPending}
          >
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            className={dialogDestructiveClass}
            disabled={remove.isPending}
          >
            {remove.isPending ? "Deleting…" : "Yes, delete my account"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
