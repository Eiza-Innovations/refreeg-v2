// Quotes are indicative only; actual accounting comes from verified Breet trades.
export const CRYPTO_MINIMUM_USDT = 15;
export function parseCryptoAmount(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d{1,9}(\.\d{1,6})?$/.test(value))
    return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= CRYPTO_MINIMUM_USDT
    ? amount
    : null;
}
export function estimateCryptoDonation(
  amount: number,
  rate: number,
  charges: {
    markupPercent: number;
    providerPercent: number;
    withdrawalNgn: number;
  },
) {
  const { markupPercent, providerPercent, withdrawalNgn } = charges;
  if (
    !Number.isFinite(amount) ||
    amount < CRYPTO_MINIMUM_USDT ||
    !Number.isFinite(rate) ||
    rate <= 0 ||
    !Number.isFinite(markupPercent) ||
    markupPercent < 0 ||
    markupPercent > 10 ||
    !Number.isFinite(providerPercent) ||
    providerPercent < 0 ||
    providerPercent >= 100 ||
    !Number.isFinite(withdrawalNgn) ||
    withdrawalNgn < 0
  )
    throw new Error("Invalid crypto estimate");
  const retained = 1 - (markupPercent + providerPercent) / 100;
  if (retained <= 0) throw new Error("Invalid crypto fee configuration");
  const units = Math.ceil(((amount + withdrawalNgn / rate) / retained) * 1e6);
  if (!Number.isSafeInteger(units) || units > 999999999999999)
    throw new Error("Invalid crypto total");
  const total = units / 1e6;
  const chargeAmount = Math.round((total - amount) * 1e6) / 1e6;
  return { amount, rate, gross: amount * rate, charges: chargeAmount, total };
}

export function creditedDonationNgn(
  gross: number,
  requested: number | null,
  expected: number | null,
) {
  if (!Number.isFinite(gross) || gross < 0)
    throw new Error("Invalid verified donation value");
  if (requested === null) return Math.round(gross);
  if (
    !Number.isFinite(requested) ||
    requested <= 0 ||
    expected === null ||
    !Number.isFinite(expected) ||
    expected < requested
  )
    throw new Error("Invalid payment intent amounts");
  return Math.round((gross * requested) / expected);
}
export function compareCryptoAmount(expected: number | null, received: number) {
  if (expected === null) return "unspecified";
  const difference = Math.round(received * 1e6) - Math.round(expected * 1e6);
  return difference < 0 ? "underpaid" : difference > 0 ? "overpaid" : "matched";
}
