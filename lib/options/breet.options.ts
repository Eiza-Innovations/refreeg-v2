import type { Option } from "@/types/options";

export const breetPaymentStatusOptions = [
  { value: "awaiting_payment", label: "Waiting for your transfer" },
  { value: "pending", label: "Confirming your transfer" },
  { value: "flagged", label: "Payment under review" },
  { value: "deleted", label: "Payment unsuccessful" },
] as const satisfies readonly Option[];
