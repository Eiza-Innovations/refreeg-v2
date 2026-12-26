import "server-only";
import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import {
  accountLabel,
  formatKobo,
  withdrawalBreakdown,
} from "@/lib/money-wallet/amounts";
import { MIN_PAYOUT_KOBO } from "@/lib/money-wallet/config";
import {
  applyWalletEntries,
  INSUFFICIENT_BALANCE,
} from "@/lib/money-wallet/post-entry";
import { settleWithdrawal } from "@/lib/money-wallet/settle-withdrawal";
import { getLatestKycStatus } from "@/lib/auth/require-kyc";
import { consumeAdminActionCode } from "@/lib/auth/admin-action-code";
import { getOrganizationGate } from "@/lib/organizations/verification-gate";
import { isForeignPayoutCountry } from "@/lib/payments/payout-country";
import Paystack from "@/services/paystack";
import type { WithdrawalInput } from "@/lib/schemas/withdrawal.schema";
import type { WithdrawalResult } from "@/types/money-wallet-types";

const TOO_MUCH = "That is more than you can withdraw.";

/** The request never reached the bank, so the money can safely go back. */
function wasRejected(error: unknown) {
  const status = (error as { response?: { status?: number } }).response?.status;
  return Boolean(status && status >= 400 && status < 500 && status !== 408);
}

/** Callers pass the session user's id. Every other check happens here. */
export async function withdrawFromWallet(
  userId: string,
  { amountNaira, code }: WithdrawalInput,
): Promise<WithdrawalResult> {
  const amountKobo = amountNaira * 100;
  const { feeKobo, netKobo } = withdrawalBreakdown(amountKobo);
  if (netKobo < MIN_PAYOUT_KOBO) {
    return {
      success: false,
      error: `You must receive at least ${formatKobo(MIN_PAYOUT_KOBO)} after the fee.`,
    };
  }

  const organization = await getOrganizationGate(userId, "payout");
  if (organization.block) {
    return { success: false, error: organization.block.message };
  }
  if (
    !organization.isOrganization &&
    (await getLatestKycStatus(userId)) !== "approved"
  ) {
    return { success: false, error: "Verify your identity (KYC) first." };
  }

  const [profile, wallet] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        bankName: true,
        accountNumber: true,
        accountName: true,
        payoutCountry: true,
      },
    }),
    prisma.moneyWallet.findUnique({
      where: { userId },
      select: { id: true, availableKobo: true },
    }),
  ]);
  if (!profile?.bankName || !profile.accountNumber) {
    return { success: false, error: "Add a payout account first." };
  }
  if (isForeignPayoutCountry(profile.payoutCountry)) {
    return { success: false, error: "Withdrawals need a Nigerian account." };
  }
  if (!wallet || wallet.availableKobo < BigInt(amountKobo)) {
    return { success: false, error: TOO_MUCH };
  }

  const bank = (await Paystack.listBanks()).find(
    ({ name }) => name === profile.bankName,
  );
  if (!bank) {
    return {
      success: false,
      error: "We could not match your bank. Save your payout account again.",
    };
  }

  const codeError = await consumeAdminActionCode(userId, code);
  if (codeError) return { success: false, error: codeError };

  let recipient: string;
  try {
    recipient = await Paystack.createTransferRecipient({
      name: profile.accountName ?? "RefreeG creator",
      accountNumber: profile.accountNumber,
      bankCode: bank.code,
    });
  } catch (error) {
    console.error("[Wallet] Transfer recipient rejected:", error);
    return {
      success: false,
      error: "Your bank account was not accepted. Check your payout details.",
    };
  }

  const reference = `wd_${randomUUID().replaceAll("-", "")}`;
  const last4 = profile.accountNumber.slice(-4);
  const bankName = profile.bankName;
  const account = accountLabel(bankName, last4);

  // The money leaves the wallet before Paystack hears about the transfer.
  try {
    await prisma.$transaction(async (tx) => {
      await applyWalletEntries(tx, wallet.id, [
        {
          type: "withdrawal",
          amountKobo: BigInt(amountKobo),
          key: `withdrawal:${reference}`,
          title: `Withdrawn to ${account}`,
        },
      ]);
      await tx.withdrawal.create({
        data: {
          walletId: wallet.id,
          amountKobo: BigInt(amountKobo),
          feeKobo: BigInt(feeKobo),
          netKobo: BigInt(netKobo),
          bankName,
          last4,
          reference,
        },
      });
    });
  } catch (error) {
    console.error("[Wallet] Could not debit wallet:", error);
    const short =
      error instanceof Error && error.message === INSUFFICIENT_BALANCE;
    return {
      success: false,
      error: short ? TOO_MUCH : "We could not start the withdrawal. Try again.",
    };
  }

  try {
    const transfer = await Paystack.initiateTransfer({
      amountKobo: netKobo,
      recipient,
      reference,
      reason: "RefreeG wallet withdrawal",
    });
    if (transfer.status === "success") {
      await settleWithdrawal(reference, "success");
    }
  } catch (error) {
    console.error(`[Wallet] Transfer ${reference} errored:`, error);
    if (wasRejected(error)) {
      await settleWithdrawal(reference, "failed");
      return {
        success: false,
        error:
          "The transfer could not be started. Your money is back in your wallet.",
      };
    }
    // Unknown outcome: stays pending until the webhook or reconciliation.
  }

  return { success: true };
}
