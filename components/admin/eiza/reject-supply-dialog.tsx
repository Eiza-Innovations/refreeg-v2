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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import {
  dialogCancelClass,
  dialogContentClass,
  dialogDestructiveClass,
} from "@/components/ui/field-styles";
import { useRejectEizaSupply } from "@/hooks/use-eiza-supply";
import { formatCoins } from "@/lib/rewards/eiza-supply-math";
import type { SupplyRequestDecisionProps } from "@/types/eiza-supply-types";

export function RejectSupplyDialog({ change }: SupplyRequestDecisionProps) {
  const [open, setOpen] = useState(false);
  const reject = useRejectEizaSupply();

  const error = reject.data?.error ?? reject.error?.message;

  const handleReject = () => {
    if (reject.isPending) return;
    reject.mutate(change.id, {
      onSuccess: (result) => {
        if (result.success) setOpen(false);
      },
    });
  };

  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (!next) reject.reset();
  };

  return (
    <AlertDialog open={open} onOpenChange={changeOpen}>
      <AlertDialogTrigger asChild>
        <Button variant="surface" size="sm">
          Reject
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className={dialogContentClass}>
        <AlertDialogHeader>
          <AlertDialogTitle>Reject this {change.action}?</AlertDialogTitle>
          <AlertDialogDescription>
            {change.requestedBy}&apos;s request for {formatCoins(change.amount)}{" "}
            EIZA is closed and supply stays as it is. This can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FieldError message={error} />
        <AlertDialogFooter>
          <AlertDialogCancel
            className={dialogCancelClass}
            disabled={reject.isPending}
          >
            Keep it
          </AlertDialogCancel>
          <AlertDialogAction
            className={dialogDestructiveClass}
            disabled={reject.isPending}
            onClick={(event) => {
              event.preventDefault();
              handleReject();
            }}
          >
            {reject.isPending ? "Rejecting…" : "Reject request"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
