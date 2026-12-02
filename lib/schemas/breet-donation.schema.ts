import { z } from "zod";
import {
  CRYPTO_MINIMUM_USDT,
  parseCryptoAmount,
} from "@/lib/payments/breet-estimate";

export const breetReceiptEmailSchema = z
  .string()
  .trim()
  .pipe(
    z.union([
      z.literal(""),
      z.string().max(254).email("Enter a valid receipt email address."),
    ]),
  );

export const breetDonationSchema = z.object({
  receiptEmail: breetReceiptEmailSchema,
  amount: z.string().refine((amount) => parseCryptoAmount(amount) !== null, {
    message: `Enter at least ${CRYPTO_MINIMUM_USDT} USDT, up to six decimal places.`,
  }),
});
