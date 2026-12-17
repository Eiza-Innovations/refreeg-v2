import { z } from "zod";
import {
  eizaBurnPoolOptions,
  eizaMintPoolOptions,
} from "@/lib/options/eiza-supply.options";

const code = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Enter the 6-digit code from your email");

const choosePool = "Choose where the coins go";
const [firstPool, ...otherPools] = [
  ...eizaMintPoolOptions,
  ...eizaBurnPoolOptions,
].map((option) => option.value);

export const eizaSupplyRequestSchema = z
  .object({
    action: z.enum(["mint", "burn"]),
    amount: z.coerce
      .number({ invalid_type_error: "Enter an amount" })
      .int("Use whole coins")
      .positive("Enter an amount above zero")
      .max(2_000_000_000, "That amount is too large"),
    pool: z.enum([firstPool, ...otherPools], {
      errorMap: () => ({ message: choosePool }),
    }),
    reason: z
      .string()
      .trim()
      .min(1, "Say why, it goes in the audit log")
      .max(500, "Keep the reason under 500 characters"),
    approverId: z.string().uuid("Choose a second approver"),
    code,
  })
  .refine(
    ({ action, pool }) =>
      (action === "mint" ? eizaMintPoolOptions : eizaBurnPoolOptions).some(
        (option) => option.value === pool,
      ),
    { path: ["pool"], message: choosePool },
  );

export const eizaSupplyApproveSchema = z.object({
  requestId: z.string().uuid(),
  code,
});

export type EizaSupplyRequestInput = z.infer<typeof eizaSupplyRequestSchema>;
export type EizaSupplyApproveInput = z.infer<typeof eizaSupplyApproveSchema>;
