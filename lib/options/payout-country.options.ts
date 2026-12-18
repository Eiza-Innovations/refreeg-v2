import type { PayoutCountryOption } from "@/types/payout-types";

/** NG settles through Paystack and Flutterwave; every other country is Flutterwave only. */
export const payoutCountryOptions = [
  { value: "NG", label: "Nigeria", needsBranch: false },
  { value: "GH", label: "Ghana", needsBranch: true },
  { value: "KE", label: "Kenya", needsBranch: false },
  { value: "RW", label: "Rwanda", needsBranch: true },
  { value: "TZ", label: "Tanzania", needsBranch: true },
  { value: "UG", label: "Uganda", needsBranch: true },
] as const satisfies readonly PayoutCountryOption[];
