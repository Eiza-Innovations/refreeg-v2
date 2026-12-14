import { calculateLegacyCheckoutTotals } from "@/lib/payments/legacy-fees";
import {
  calculatePaymentBreakdown,
  parseBooleanMeta,
} from "@/lib/payments/fee-breakdown";
import type { VerifiedPaystackTx } from "@/types/payment-types";

export function expectedKoboFor(
  full: VerifiedPaystackTx,
  giftNaira: number,
  tipNaira: number,
): { ok: boolean; chargedKobo: number; expectedTotalNaira: number } {
  const isInternational = parseBooleanMeta(full.metadata?.is_international);
  const expectedTotalNaira = calculatePaymentBreakdown({
    amount: giftNaira,
    provider: "paystack",
    tipAmount: tipNaira,
    isInternational,
  }).totalCharge;

  const expectedTotalKobo = Math.round(expectedTotalNaira * 100);
  const legacyTotalsKobo = calculateLegacyCheckoutTotals(
    giftNaira,
    "paystack",
    tipNaira,
  ).map((total) => Math.round(total * 100));

  const chargedKobo = Number(full.amount);

  return {
    ok:
      Number.isFinite(chargedKobo) &&
      Number.isFinite(giftNaira) &&
      giftNaira > 0 &&
      Number.isFinite(tipNaira) &&
      tipNaira >= 0 &&
      (chargedKobo === expectedTotalKobo ||
        (!full.metadata?.fee_policy && legacyTotalsKobo.includes(chargedKobo))),
    chargedKobo,
    expectedTotalNaira,
  };
}
