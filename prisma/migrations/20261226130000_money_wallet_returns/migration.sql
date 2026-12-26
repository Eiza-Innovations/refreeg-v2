-- AlterEnum
ALTER TYPE "MoneyWalletEntryType" ADD VALUE 'clawback';
ALTER TYPE "MoneyWalletEntryType" ADD VALUE 'restore';

-- A refund after a withdrawal leaves the creator owing money.
ALTER TABLE "money_wallets" DROP CONSTRAINT "money_wallets_balances_not_negative";
ALTER TABLE "money_wallets" ADD CONSTRAINT "money_wallets_pending_not_negative" CHECK ("pending_kobo" >= 0);
