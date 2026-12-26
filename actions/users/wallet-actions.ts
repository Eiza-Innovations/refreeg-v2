"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth/auth";
import { issueAdminActionCode } from "@/lib/auth/admin-action-code";
import { isMoneyWalletEnabled } from "@/lib/money-wallet/config";
import { withdrawFromWallet } from "@/lib/money-wallet/withdraw";
import {
  withdrawalSchema,
  type WithdrawalInput,
} from "@/lib/schemas/withdrawal.schema";
import { sendOtpEmail } from "@/services/mail";
import type { WithdrawalResult } from "@/types/money-wallet-types";

export async function sendWithdrawalCode(): Promise<WithdrawalResult> {
  const session = await auth();
  if (!session?.user?.id || !session.user.email) {
    return { success: false, error: "Not authenticated" };
  }
  if (!isMoneyWalletEnabled) {
    return { success: false, error: "Withdrawals are not open yet." };
  }

  // The action-code store is per user, so creators can share it with admins.
  const issued = await issueAdminActionCode(session.user.id);
  if ("error" in issued) return { success: false, error: issued.error };

  const sent = await sendOtpEmail({
    email: session.user.email,
    userName: session.user.name ?? "there",
    otpCode: issued.code,
  });
  if (!sent.success) {
    return {
      success: false,
      error: "We could not email your code. Try again.",
    };
  }
  return { success: true };
}

export async function requestWithdrawal(
  input: WithdrawalInput,
): Promise<WithdrawalResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: "Not authenticated" };
  }
  if (!isMoneyWalletEnabled) {
    return { success: false, error: "Withdrawals are not open yet." };
  }
  const parsed = withdrawalSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0].message };
  }

  const result = await withdrawFromWallet(session.user.id, parsed.data);
  revalidatePath("/wallet");
  return result;
}
