import Flutterwave from "@/services/flutterwave";
import { prisma } from "@/lib/prisma";
import { mapPrismaToProfile } from "@/lib/users/profile-core";
import { payoutCountryOptions } from "@/lib/options/payout-country.options";
import { foreignAccountNumberSchema } from "@/lib/schemas/bank.schema";
import type { ForeignPayoutInput } from "@/types/payout-types";

/**
 * Saves a payout account outside Nigeria. Nothing is written unless Flutterwave
 * creates the subaccount, so a saved account is always a payable one.
 */
export async function saveForeignPayoutAccount(input: ForeignPayoutInput) {
  const country = payoutCountryOptions.find((c) => c.value === input.country);
  if (!country) return { error: "Payouts are not supported in this country" };

  const number = foreignAccountNumberSchema.safeParse(input.accountNumber);
  if (!number.success) return { error: number.error.issues[0].message };

  const banks = await Flutterwave.listBanks(country.value);
  const bank = banks.find((b) => b.code === input.bankCode);
  if (!bank) return { error: "Select a bank from the list" };

  if (country.needsBranch) {
    const branches = await Flutterwave.listBankBranches(String(bank.id));
    if (!branches.some((b) => b.code === input.branchCode)) {
      return { error: "Select a bank branch from the list" };
    }
  }

  const subaccount = await Flutterwave.createSubaccount({
    account_number: input.accountNumber,
    bank_code: bank.code,
    business_name: input.accountName,
    business_email: input.email,
    business_mobile: input.mobile,
    country: country.value,
    branch_code: country.needsBranch ? input.branchCode : undefined,
  });

  const user = await prisma.user.update({
    where: { id: input.userId },
    data: {
      accountNumber: input.accountNumber,
      bankName: bank.name,
      accountName: input.accountName,
      payoutCountry: country.value,
      flutterwaveSubAccountId: subaccount.subaccount_id,
      subAccountCode: null,
    },
  });

  return { profile: mapPrismaToProfile(user) };
}
