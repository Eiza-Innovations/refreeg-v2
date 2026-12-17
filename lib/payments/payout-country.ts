import { payoutCountryOptions } from "@/lib/options/payout-country.options";

export function isForeignPayoutCountry(country?: string | null): boolean {
  return Boolean(country && country !== "NG");
}

export function findPayoutCountry(code?: string | null) {
  return payoutCountryOptions.find((country) => country.value === code);
}

export function payoutCountryNeedsBranch(country?: string | null): boolean {
  return Boolean(findPayoutCountry(country)?.needsBranch);
}

/** Prisma filter for creators Nigerian bank tooling can act on. */
export const nigerianPayoutWhere = [
  { payoutCountry: null },
  { payoutCountry: "NG" },
];

export const FOREIGN_PAYOUT_CHECKOUT_ERROR =
  "This organizer is paid outside Nigeria, so this payment method is not available. Please give a one-time donation on the RefreeG website.";
