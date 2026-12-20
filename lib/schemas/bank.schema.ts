import { z } from "zod";
import {
  isForeignPayoutCountry,
  payoutCountryNeedsBranch,
} from "@/lib/payments/payout-country";

export const foreignAccountNumberSchema = z
  .string()
  .regex(/^\d{6,20}$/, "Enter an account number of 6 to 20 digits");

export const bankDetailsSchema = z
  .object({
    payoutCountry: z.string(),
    accountNumber: z.string().trim().min(1, "Account number is required"),
    bankName: z.string().min(1, "Select your bank"),
    accountName: z.string().trim().min(1, "Account name is required"),
    branchCode: z.string(),
  })
  .superRefine((form, ctx) => {
    if (!isForeignPayoutCountry(form.payoutCountry)) return;
    const number = foreignAccountNumberSchema.safeParse(form.accountNumber);
    if (!number.success) {
      ctx.addIssue({
        code: "custom",
        path: ["accountNumber"],
        message: number.error.issues[0].message,
      });
    }
    if (payoutCountryNeedsBranch(form.payoutCountry) && !form.branchCode) {
      ctx.addIssue({
        code: "custom",
        path: ["branchCode"],
        message: "Select your branch",
      });
    }
  });

export const createSubaccountSchema = z.object({
  account_number: z.string().trim().min(1, "Account number is required"),
  bank_code: z.string().trim().min(1, "Bank code is required"),
  business_name: z.string().trim().min(1, "Business name is required"),
  business_mobile: z.string().trim().optional(),
  country: z.string().trim().length(2).optional(),
  branch_code: z.string().trim().max(30).optional(),
});

export const mobileBankDetailsSchema = z.object({
  accountNumber: z
    .string()
    .trim()
    .regex(/^\d{10}$/, "Account number must be a 10-digit NUBAN"),
  bankName: z.string().trim().min(1, "Bank name is required").max(120),
  accountName: z.string().trim().min(1, "Account name is required").max(160),
});
