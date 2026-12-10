import { z } from "zod";

export const createSubaccountSchema = z.object({
  account_number: z.string().trim().min(1, "Account number is required"),
  bank_code: z.string().trim().min(1, "Bank code is required"),
  business_name: z.string().trim().min(1, "Business name is required"),
  business_mobile: z.string().trim().optional(),
});

export const mobileBankDetailsSchema = z.object({
  accountNumber: z
    .string()
    .trim()
    .regex(/^\d{10}$/, "Account number must be a 10-digit NUBAN"),
  bankName: z.string().trim().min(1, "Bank name is required").max(120),
  accountName: z.string().trim().min(1, "Account name is required").max(160),
});
