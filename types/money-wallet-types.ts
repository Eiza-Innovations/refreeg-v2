import type { MoneyWalletEntryType } from "@prisma/client";
import type { ReactNode } from "react";
import type { movementFilterOptions } from "@/lib/options/money-wallet.options";

export type MovementFilter = (typeof movementFilterOptions)[number]["value"];

export type WalletEntryInput = {
  userId: string;
  type: MoneyWalletEntryType;
  amountKobo: bigint;
  key: string;
  title: string;
};

export type WalletMovement = {
  id: string;
  type: MoneyWalletEntryType;
  amountKobo: number;
  title: string;
  createdAt: string;
};

export type PayoutAccount = {
  bankName: string;
  last4: string;
  accountName: string | null;
};

export type WalletSummary = {
  availableKobo: number;
  pendingKobo: number;
  movements: WalletMovement[];
  payoutAccount: PayoutAccount | null;
  sending:
    | (Pick<PayoutAccount, "bankName" | "last4"> & {
        netKobo: number;
      })
    | null;
};

export type WithdrawalResult = { success: boolean; error?: string };

export type WalletViewProps = { wallet: WalletSummary };

export type WalletBalanceCardProps = {
  availableKobo: number;
  pendingKobo: number;
  sending: WalletSummary["sending"];
  onWithdraw: () => void;
};

export type PayoutAccountCardProps = { account: PayoutAccount | null };

export type WalletMovementsProps = { movements: WalletMovement[] };

export type WithdrawDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  availableKobo: number;
  account: PayoutAccount | null;
};

/** The parts of Paystack's refund and dispute records the wallet reads. */
export type PaystackRefund = {
  amount: number | string;
  status: string;
  transaction_reference?: string;
};

export type PaystackDispute = {
  status: string;
  resolution?: string | null;
  refund_amount?: number | string | null;
  transaction?: { reference?: string } | null;
};

export type WalletRowProps = { label: ReactNode; value: ReactNode };

export type WalletDriftRow = { id: string };
