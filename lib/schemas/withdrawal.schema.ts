import { z } from "zod";

export const withdrawalSchema = z.object({
  amountNaira: z
    .number()
    .int("Enter a whole naira amount")
    .positive("Enter an amount"),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code"),
});

export type WithdrawalInput = z.infer<typeof withdrawalSchema>;
