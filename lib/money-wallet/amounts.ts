import { formatCurrency } from "@/lib/utils";

export const WITHDRAWAL_FEE_PERCENT = 5;

export const formatKobo = (kobo: number) =>
  formatCurrency(kobo / 100, "NGN", { maximumFractionDigits: 2 });

export const accountLabel = (bankName: string, last4: string) =>
  `${bankName} · ${last4}`;

/** The fee comes out of the amount withdrawn, rounded to the nearest kobo. */
export function withdrawalBreakdown(amountKobo: number) {
  const feeKobo = Math.round((amountKobo * WITHDRAWAL_FEE_PERCENT) / 100);
  return { feeKobo, netKobo: amountKobo - feeKobo };
}
