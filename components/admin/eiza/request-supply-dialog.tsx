"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field-error";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { dialogContentClass, fieldClass } from "@/components/ui/field-styles";
import { SupplyAmountInput } from "@/components/admin/eiza/supply-amount-input";
import { SupplyCodeField } from "@/components/admin/eiza/supply-code-field";
import { SupplyOptionSelect } from "@/components/admin/eiza/supply-option-select";
import { SupplyPreview } from "@/components/admin/eiza/supply-preview";
import { useToast } from "@/hooks/use-toast";
import { useRequestEizaSupply } from "@/hooks/use-eiza-supply";
import { useValidator } from "@/hooks/use-validator";
import {
  eizaBurnPoolOptions,
  eizaMintPoolOptions,
} from "@/lib/options/eiza-supply.options";
import { previewSupplyChange } from "@/lib/rewards/eiza-supply-math";
import { eizaSupplyRequestSchema } from "@/lib/schemas/eiza-supply.schema";
import type { RequestSupplyDialogProps } from "@/types/eiza-supply-types";

/** Mint or burn request; the named second approver makes it happen. */
export function RequestSupplyDialog({
  action,
  snapshot,
}: RequestSupplyDialogProps) {
  const isMint = action === "mint";
  const poolOptions = isMint ? eizaMintPoolOptions : eizaBurnPoolOptions;
  const emptyForm = {
    action,
    amount: "",
    pool: poolOptions[0].value as string,
    reason: "",
    approverId: "",
    code: "",
  };

  const [open, setOpen] = useState(false);
  const [submitError, setSubmitError] = useState<string>();
  const [form, setForm] = useState(emptyForm);
  const setFormFields = (key: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  const { errors, validate } = useValidator({
    store: form,
    schema: eizaSupplyRequestSchema,
  });
  const request = useRequestEizaSupply();
  const { toast } = useToast();
  const preview = previewSupplyChange(
    snapshot.overview,
    action,
    Number(form.amount) || 0,
  );
  const verb = isMint ? "mint" : "burn";
  const approverOptions = snapshot.approvers.map((approver) => ({
    label: `${approver.name} · Super admin`,
    value: approver.id,
  }));

  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (next) return;
    setForm(emptyForm);
    setSubmitError(undefined);
  };

  const handleSubmit = () => {
    setSubmitError(undefined);
    if (!validate() || request.isPending) return;
    if (preview.error) return setSubmitError(preview.error);
    request.mutate(eizaSupplyRequestSchema.parse(form), {
      onSuccess: (result) => {
        if (!result.success) return setSubmitError(result.error);
        changeOpen(false);
        toast({
          title: `${isMint ? "Mint" : "Burn"} sent for approval`,
          description: "Supply changes once the second approver signs off.",
        });
      },
      onError: (failure) => setSubmitError(failure.message),
    });
  };

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button variant={isMint ? "ink" : "surface"} size="sm">
          {isMint ? "Mint" : "Burn"}
        </Button>
      </DialogTrigger>
      <DialogContent className={`${dialogContentClass} sm:max-w-md`}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-fraunces text-2xl font-normal">
            {isMint ? "Mint" : "Burn"} EIZA
            <Badge variant="live">Super admin only</Badge>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <SupplyAmountInput
            value={form.amount}
            error={errors.amount}
            onChange={(value) => setFormFields("amount", value)}
          />
          <SupplyOptionSelect
            id="supply-pool"
            label={isMint ? "Destination" : "Burn from"}
            value={form.pool}
            options={poolOptions}
            error={errors.pool}
            onChange={(value) => setFormFields("pool", value)}
          />
          <div className="space-y-2">
            <Label htmlFor="supply-reason">
              Reason (shown in the audit log)
            </Label>
            <Textarea
              id="supply-reason"
              value={form.reason}
              onChange={(event) => setFormFields("reason", event.target.value)}
              className={`${fieldClass} min-h-[72px]`}
            />
            <FieldError message={errors.reason} />
          </div>
          <SupplyPreview preview={preview} />
          <SupplyOptionSelect
            id="supply-approver"
            label="Second approver"
            placeholder={
              approverOptions.length
                ? "Choose an admin"
                : "No other admin can approve"
            }
            value={form.approverId}
            options={approverOptions}
            error={errors.approverId}
            onChange={(value) => setFormFields("approverId", value)}
          />
          <SupplyCodeField
            id="supply-code"
            value={form.code}
            error={errors.code}
            disabled={request.isPending}
            onChange={(value) => setFormFields("code", value)}
          />
          <FieldError message={submitError} />
        </div>

        <DialogFooter>
          <Button
            variant="surface"
            onClick={() => changeOpen(false)}
            disabled={request.isPending}
          >
            Cancel
          </Button>
          <Button
            variant={isMint ? "ink" : "rust"}
            onClick={handleSubmit}
            disabled={request.isPending || approverOptions.length === 0}
          >
            {request.isPending ? "Sending…" : `Request ${verb}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
