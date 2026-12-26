import type { MoneyWalletEntryType } from "@prisma/client";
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
  sending: (PayoutAccount & { netKobo: number }) | null;
};

export type WithdrawalInput = { amountNaira: number; code: string };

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
