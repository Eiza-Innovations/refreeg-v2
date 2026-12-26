import Link from "next/link";
import { Landmark } from "lucide-react";
import { P, Span, Strong } from "@/components/marketing/Typography";
import { Card } from "@/components/ui/card";
import { accountLabel } from "@/lib/money-wallet/amounts";
import type { PayoutAccountCardProps } from "@/types/money-wallet-types";

export function PayoutAccountCard({ account }: PayoutAccountCardProps) {
  return (
    <Card variant="surface" className="p-6">
      <div className="flex items-center justify-between text-sm">
        <Strong>Payout account</Strong>
        <Link href="/dashboard/payouts" className="text-blue-accent">
          {account ? "Change" : "Add new"}
        </Link>
      </div>
      {account ? (
        <div className="mt-4 flex items-center gap-3">
          <div className="rounded-md bg-cream-muted p-2">
            <Landmark className="h-4 w-4 text-ink/60" />
          </div>
          <div>
            <P className="text-sm font-medium text-ink">
              {accountLabel(account.bankName, account.last4)}
            </P>
            <Span className="text-xs text-ink/60">Withdrawals only</Span>
          </div>
        </div>
      ) : (
        <P className="mt-4 text-sm text-ink/60">
          Add a bank account to withdraw.
        </P>
      )}
    </Card>
  );
}
