import type { PaymentProviderOption } from "@/types/payment-types";

export const paymentProviderOptions = [
  {
    id: "paystack",
    name: "Paystack",
    logo: "/paystack.png",
  },
  {
    id: "flutterwave",
    name: "Flutterwave",
    logo: "/flutterwave.png",
  },
] as const satisfies readonly PaymentProviderOption[];
