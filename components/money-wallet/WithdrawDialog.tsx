"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import {
  requestWithdrawal,
  sendWithdrawalCode,
} from "@/actions/users/wallet-actions";
import { Heading, Span } from "@/components/marketing/Typography";
import { WalletRow } from "@/components/money-wallet/WalletRow";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Eyebrow } from "@/components/ui/eyebrow";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResponsiveDialogContent } from "@/components/ui/responsive-dialog-content";
import { useValidator } from "@/hooks/use-validator";
import { formatThousands } from "@/lib/format-number-input";
import {
  accountLabel,
  formatKobo,
  WITHDRAWAL_FEE_PERCENT,
  withdrawalBreakdown,
} from "@/lib/money-wallet/amounts";
import { withdrawalSchema } from "@/lib/schemas/withdrawal.schema";
import type { WithdrawDialogProps } from "@/types/money-wallet-types";

export function WithdrawDialog({
  open,
  onOpenChange,
  availableKobo,
  account,
}: WithdrawDialogProps) {
  const router = useRouter();
  const [form, setForm] = useState({ amount: "", code: "" });
  const setFormFields = (key: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  const values = {
    amountNaira: Number(form.amount.replaceAll(",", "")),
    code: form.code,
  };
  const { errors, validate } = useValidator({
    store: values,
    schema: withdrawalSchema,
  });
  const amountKobo = values.amountNaira * 100;
  const { feeKobo, netKobo } = withdrawalBreakdown(amountKobo);

  const sendCode = useMutation({ mutationFn: sendWithdrawalCode });
  const withdraw = useMutation({
    mutationFn: requestWithdrawal,
    onSuccess: (result) => {
      if (!result.success) return;
      setForm({ amount: "", code: "" });
      sendCode.reset();
      onOpenChange(false);
      router.refresh();
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent className="bg-surface sm:rounded-3xl">
        <DialogTitle asChild>
          <Heading size="panel">Withdraw</Heading>
        </DialogTitle>
        <DialogDescription>
          {formatKobo(availableKobo)} free to withdraw
        </DialogDescription>

        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!validate() || withdraw.isPending) return;
            withdraw.mutate(values);
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="withdraw-amount">
              <Eyebrow>Amount (₦)</Eyebrow>
            </Label>
            <div className="flex items-center gap-2">
              <Input
                id="withdraw-amount"
                inputMode="numeric"
                value={form.amount}
                onChange={(event) =>
                  setFormFields("amount", formatThousands(event.target.value))
                }
                className="h-14 font-fraunces text-3xl"
              />
              <Button
                type="button"
                variant="link"
                className="text-blue-accent"
                onClick={() =>
                  setFormFields(
                    "amount",
                    formatThousands(String(Math.floor(availableKobo / 100))),
                  )
                }
              >
                All free funds
              </Button>
            </div>
          </div>
          <FieldError message={errors.amountNaira} />

          <div className="space-y-2 rounded-lg bg-cream p-4 text-sm">
            <WalletRow
              label={<Span>To</Span>}
              value={
                account
                  ? accountLabel(account.bankName, account.last4)
                  : "No payout account"
              }
            />
            <WalletRow
              label={<Span>Withdrawal fee ({WITHDRAWAL_FEE_PERCENT}%)</Span>}
              value={formatKobo(feeKobo)}
            />
            <div className="font-semibold text-ink">
              <WalletRow
                label={<Span>You receive</Span>}
                value={formatKobo(netKobo)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="withdraw-code">
              <Eyebrow>Code from your email</Eyebrow>
            </Label>
            <div className="flex items-center gap-2">
              <Input
                id="withdraw-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={form.code}
                onChange={(event) => setFormFields("code", event.target.value)}
              />
              <Button
                type="button"
                variant="surface"
                disabled={sendCode.isPending}
                onClick={() => sendCode.mutate()}
              >
                {sendCode.data?.success ? "Sent" : "Send code"}
              </Button>
            </div>
          </div>
          <FieldError
            message={
              errors.code ??
              sendCode.data?.error ??
              sendCode.error?.message ??
              withdraw.data?.error ??
              withdraw.error?.message
            }
          />

          <Button
            type="submit"
            variant="lime"
            className="w-full"
            disabled={withdraw.isPending}
          >
            {withdraw.isPending
              ? "Sending…"
              : `Withdraw ${formatKobo(amountKobo)}`}
          </Button>
        </form>
      </ResponsiveDialogContent>
    </Dialog>
  );
}
