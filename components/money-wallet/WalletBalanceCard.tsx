import { Download } from "lucide-react";
import { Heading, P, Span } from "@/components/marketing/Typography";
import { WalletRow } from "@/components/money-wallet/WalletRow";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Eyebrow } from "@/components/ui/eyebrow";
import { accountLabel, formatKobo } from "@/lib/money-wallet/amounts";
import type { WalletBalanceCardProps } from "@/types/money-wallet-types";

export function WalletBalanceCard({
  availableKobo,
  pendingKobo,
  sending,
  onWithdraw,
}: WalletBalanceCardProps) {
  const free = Math.max(availableKobo, 0);
  const total = free + pendingKobo;
  const pendingShare = total ? (pendingKobo / total) * 100 : 0;

  return (
    <Card variant="ink" className="space-y-4 p-6 shadow-elevated">
      <div>
        <Eyebrow className="text-ink-foreground/60">Available</Eyebrow>
        <Heading as="p" size="block" className="text-ink-foreground">
          {formatKobo(availableKobo)}
        </Heading>
        {availableKobo < 0 && (
          <P className="text-xs text-gold">
            A donation you had withdrawn was refunded or disputed. New donations
            repay this first.
          </P>
        )}
        {sending && (
          <P className="text-xs text-ink-foreground/60">
            {formatKobo(sending.netKobo)} on its way to{" "}
            {accountLabel(sending.bankName, sending.last4)}. Bank transfers
            usually arrive within minutes.
          </P>
        )}
      </div>
      <div className="space-y-2 text-sm">
        <WalletRow
          label={<Span className="text-ink-foreground/60">Settling</Span>}
          value={<Span className="text-gold">{formatKobo(pendingKobo)}</Span>}
        />
        <WalletRow
          label={
            <Span className="text-ink-foreground/60">Free to withdraw</Span>
          }
          value={<Span className="text-lime">{formatKobo(free)}</Span>}
        />
        <div className="flex h-1 overflow-hidden rounded-full bg-ink-foreground/10">
          <div className="bg-gold" style={{ width: `${pendingShare}%` }} />
          {total > 0 && <div className="flex-1 bg-lime" />}
        </div>
      </div>
      <Button
        variant="surface"
        className="w-full"
        onClick={onWithdraw}
        disabled={availableKobo <= 0}
      >
        <Download className="mr-2 h-4 w-4" />
        Withdraw
      </Button>
    </Card>
  );
}
