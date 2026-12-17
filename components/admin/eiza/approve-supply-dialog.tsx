"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field-error";
import { dialogContentClass } from "@/components/ui/field-styles";
import { SupplyCodeField } from "@/components/admin/eiza/supply-code-field";
import { useToast } from "@/hooks/use-toast";
import { useApproveEizaSupply } from "@/hooks/use-eiza-supply";
import { useValidator } from "@/hooks/use-validator";
import { formatCoins } from "@/lib/rewards/eiza-supply-math";
import { eizaSupplyApproveSchema } from "@/lib/schemas/eiza-supply.schema";
import type { SupplyRequestDecisionProps } from "@/types/eiza-supply-types";

export function ApproveSupplyDialog({ change }: SupplyRequestDecisionProps) {
  const [open, setOpen] = useState(false);
  const [submitError, setSubmitError] = useState<string>();
  const [form, setForm] = useState({ requestId: change.id, code: "" });
  const { errors, validate } = useValidator({
    store: form,
    schema: eizaSupplyApproveSchema,
  });
  const approve = useApproveEizaSupply();
  const { toast } = useToast();
  const verb = change.action === "mint" ? "mint" : "burn";

  const handleApprove = () => {
    setSubmitError(undefined);
    if (!validate() || approve.isPending) return;
    approve.mutate(form, {
      onSuccess: (result) => {
        if (!result.success) return setSubmitError(result.error);
        setOpen(false);
        toast({ title: `${formatCoins(change.amount)} EIZA ${verb} approved` });
      },
      onError: (failure) => setSubmitError(failure.message),
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ink" size="sm">
          Approve with 2FA
        </Button>
      </DialogTrigger>
      <DialogContent className={`${dialogContentClass} sm:max-w-md`}>
        <DialogHeader>
          <DialogTitle>
            Approve the {verb} of {formatCoins(change.amount)} EIZA
          </DialogTitle>
          <DialogDescription>
            {change.requestedBy} asked for this: {change.reason}. Supply changes
            as soon as you approve.
          </DialogDescription>
        </DialogHeader>
        <SupplyCodeField
          id={`approve-code-${change.id}`}
          value={form.code}
          error={errors.code}
          disabled={approve.isPending}
          onChange={(code) => setForm((current) => ({ ...current, code }))}
        />
        <FieldError message={submitError} />
        <DialogFooter>
          <Button
            variant="surface"
            onClick={() => setOpen(false)}
            disabled={approve.isPending}
          >
            Cancel
          </Button>
          <Button
            variant="ink"
            onClick={handleApprove}
            disabled={approve.isPending}
          >
            {approve.isPending ? "Approving…" : `Approve ${verb}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
