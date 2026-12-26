"use client";

import { useState } from "react";
import { Heading, P, Span } from "@/components/marketing/Typography";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Input } from "@/components/ui/input";
import { ResponsiveDialogContent } from "@/components/ui/responsive-dialog-content";
import { formatThousands } from "@/lib/format-number-input";
import {
  formatKobo,
  WITHDRAWAL_FEE_PERCENT,
  withdrawalBreakdown,
} from "@/lib/money-wallet/amounts";
import type { WithdrawDialogProps } from "@/types/money-wallet-types";

export function WithdrawDialog({
  open,
  onOpenChange,
  availableKobo,
  account,
}: WithdrawDialogProps) {
  const [amount, setAmount] = useState("");
  const amountKobo = Number(amount.replaceAll(",", "")) * 100;
  const { feeKobo, netKobo } = withdrawalBreakdown(amountKobo);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent className="bg-surface sm:rounded-3xl">
        <DialogTitle asChild>
          <Heading size="panel">Withdraw</Heading>
        </DialogTitle>
        <DialogDescription>
          {formatKobo(availableKobo)} free to withdraw
        </DialogDescription>

        <label className="space-y-2">
          <Eyebrow>Amount (₦)</Eyebrow>
          <div className="flex items-center gap-2">
            <Input
              inputMode="numeric"
              value={amount}
              onChange={(event) =>
                setAmount(formatThousands(event.target.value))
              }
              className="h-14 font-fraunces text-3xl"
            />
            <Button
              type="button"
              variant="link"
              className="text-blue-accent"
              onClick={() =>
                setAmount(
                  formatThousands(String(Math.floor(availableKobo / 100))),
                )
              }
            >
              All free funds
            </Button>
          </div>
        </label>

        <div className="space-y-2 rounded-lg bg-cream p-4 text-sm">
          <P className="flex justify-between">
            <Span>To</Span>
            <Span>
              {account
                ? `${account.bankName} · ${account.last4}`
                : "No payout account"}
            </Span>
          </P>
          <P className="flex justify-between">
            <Span>Withdrawal fee ({WITHDRAWAL_FEE_PERCENT}%)</Span>
            <Span>{formatKobo(feeKobo)}</Span>
          </P>
          <P className="flex justify-between font-semibold text-ink">
            <Span>You receive</Span>
            <Span>{formatKobo(netKobo)}</Span>
          </P>
        </div>

        {/* Enabled once the Paystack transfer is connected. */}
        <Button variant="lime" disabled>
          Withdrawals open soon
        </Button>
      </ResponsiveDialogContent>
    </Dialog>
  );
}
