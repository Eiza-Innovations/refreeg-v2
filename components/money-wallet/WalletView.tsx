"use client";

import { useState } from "react";
import { Heading } from "@/components/marketing/Typography";
import { PayoutAccountCard } from "@/components/money-wallet/PayoutAccountCard";
import { WalletBalanceCard } from "@/components/money-wallet/WalletBalanceCard";
import { WalletMovements } from "@/components/money-wallet/WalletMovements";
import { WithdrawDialog } from "@/components/money-wallet/withdraw-dialog";
import type { WalletViewProps } from "@/types/money-wallet-types";

export function WalletView({ wallet }: WalletViewProps) {
  const [withdrawOpen, setWithdrawOpen] = useState(false);

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8">
      <Heading as="h1" size="block">
        Wallet
      </Heading>
      <div className="grid items-start gap-4 md:grid-cols-[2fr_3fr]">
        <WalletBalanceCard
          availableKobo={wallet.availableKobo}
          pendingKobo={wallet.pendingKobo}
          sending={wallet.sending}
          onWithdraw={() => setWithdrawOpen(true)}
        />
        <PayoutAccountCard account={wallet.payoutAccount} />
      </div>
      <WalletMovements movements={wallet.movements} />
      <WithdrawDialog
        open={withdrawOpen}
        onOpenChange={setWithdrawOpen}
        availableKobo={wallet.availableKobo}
        account={wallet.payoutAccount}
      />
    </div>
  );
}
