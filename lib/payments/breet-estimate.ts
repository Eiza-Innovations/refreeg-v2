// Quotes are indicative only; actual accounting comes from verified Breet trades.
export const CRYPTO_MINIMUM_USDT = 15;
export const CRYPTO_MARKUP_PERCENT = 5;
export const CRYPTO_PROVIDER_PERCENT = 0.5;
export function parseCryptoAmount(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d{1,9}(\.\d{1,6})?$/.test(value))
    return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= CRYPTO_MINIMUM_USDT
    ? amount
    : null;
}
export function estimateCryptoDonation(amount: number, rate: number) {
  if (
    !Number.isFinite(amount) ||
    amount < CRYPTO_MINIMUM_USDT ||
    !Number.isFinite(rate) ||
    rate <= 0 ||
    !Number.isSafeInteger(Math.round(amount * rate * 100))
  )
    throw new Error("Invalid crypto estimate");
  const gross = amount * rate;
  const markup = (gross * CRYPTO_MARKUP_PERCENT) / 100;
  const providerFee = (gross * CRYPTO_PROVIDER_PERCENT) / 100;
  return {
    amount,
    rate,
    gross,
    markup,
    providerFee,
    net: gross - markup - providerFee,
  };
}
export function compareCryptoAmount(expected: number | null, received: number) {
  if (expected === null) return "unspecified";
  const difference = Math.round(received * 1e6) - Math.round(expected * 1e6);
  return difference < 0 ? "underpaid" : difference > 0 ? "overpaid" : "matched";
}
