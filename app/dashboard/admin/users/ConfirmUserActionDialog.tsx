"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field-error";
import { useToast } from "@/hooks/use-toast";
import { useAdminUserAction } from "@/hooks/use-admin-user-action";
import type {
  ConfirmUserActionDialogProps,
  UserActionType,
} from "@/types/role-types";

const COPY: Record<
  UserActionType,
  {
    title: string;
    body: (email: string) => string;
    confirm: string;
    done: string;
    variant: "ink" | "rust";
  }
> = {
  appoint_manager: {
    title: "Appoint manager",
    body: (email) =>
      `${email} will be able to approve or reject causes and block users.`,
    confirm: "Appoint manager",
    done: "User appointed as manager",
    variant: "ink",
  },
  remove_manager: {
    title: "Remove manager",
    body: (email) => `${email} will no longer be able to take admin actions.`,
    confirm: "Remove manager",
    done: "Manager role removed",
    variant: "ink",
  },
  block: {
    title: "Block user",
    body: (email) =>
      `${email} will be signed out and can't log in or use RefreeG until unblocked.`,
    confirm: "Block user",
    done: "User blocked",
    variant: "rust",
  },
  unblock: {
    title: "Unblock user",
    body: (email) => `${email} will be able to log in and use RefreeG again.`,
    confirm: "Unblock user",
    done: "User unblocked",
    variant: "ink",
  },
  delete: {
    title: "Delete user permanently",
    body: (email) =>
      `${email}'s profile, roles and KYC are wiped. This can't be undone.`,
    confirm: "Delete user",
    done: "User deleted",
    variant: "rust",
  },
};

/** Confirms one admin action on a user; shows the action's own error if it fails. */
export function ConfirmUserActionDialog({
  user,
  action,
  onOpenChange,
}: ConfirmUserActionDialogProps) {
  const { toast } = useToast();
  const mutation = useAdminUserAction();
  const copy = action ? COPY[action] : null;

  const handleOpenChange = (open: boolean) => {
    if (!open) mutation.reset();
    onOpenChange(open);
  };

  const handleConfirm = () => {
    if (!action || mutation.isPending) return;
    mutation.mutate(
      { action, userId: user.id },
      {
        onSuccess: (result) => {
          if (!result.success) return;
          toast({ title: COPY[action].done });
          handleOpenChange(false);
        },
      },
    );
  };

  return (
    <Dialog open={!!copy} onOpenChange={handleOpenChange}>
      {copy && (
        <DialogContent className="border-hairline bg-surface sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-lg text-ink">{copy.title}</DialogTitle>
            <DialogDescription className="text-ink/60">
              {copy.body(user.email)}
            </DialogDescription>
          </DialogHeader>
          <FieldError
            message={mutation.data?.error ?? mutation.error?.message}
          />
          <DialogFooter>
            <Button
              variant="surface"
              onClick={() => handleOpenChange(false)}
              disabled={mutation.isPending}
            >
              Cancel
            </Button>
            <Button
              variant={copy.variant}
              onClick={handleConfirm}
              disabled={mutation.isPending}
            >
              {mutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {copy.confirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}
