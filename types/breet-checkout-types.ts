export type BreetCheckout = {
  causeId: string;
  donorId: string | null;
  address: string;
  startedAt: number;
  intentId?: string;
  environment?: string;
};

export type BreetCheckoutPayment = {
  address: string;
  checkoutToken: string;
};

export type BreetCryptoDonationModalProps = {
  causeId: string;
  donorId: string | null;
  triggerClassName?: string;
  triggerLabel?: string;
};

export type BreetQuote = ReturnType<
  typeof import("@/lib/payments/breet-estimate").estimateCryptoDonation
> & {
  quotedAt: string;
  environment: string;
};

export type BreetReceipt = {
  reference: string;
  amount: string;
  amountUsd: string;
  rate: string;
  amountMatch: ReturnType<
    typeof import("@/lib/payments/breet-estimate").compareCryptoAmount
  >;
  belowMinimum: boolean;
};

export type PrepareBreetCheckoutInput = {
  causeId: string;
  donorId: string | null;
  guestLabel: string;
  guestReceiptEmail?: unknown;
  expectedAmount: number;
  signingSecret: string;
};

type BreetCheckoutState = ReturnType<
  typeof import("@/hooks/use-breet-checkout").useBreetCheckout
>;

export type BreetCheckoutForm = {
  preset: number | "other";
  other: string;
  receiptEmail: string;
};

export type BreetFeeSummaryProps = { quote: BreetQuote };

export type BreetCheckoutFormProps = Pick<
  BreetCheckoutState,
  | "form"
  | "amount"
  | "showReceiptEmail"
  | "setFormFields"
  | "quote"
  | "quoteLoading"
  | "errors"
  | "error"
  | "canContinue"
  | "initializeCryptoCheckout"
>;

export type BreetCheckoutReceiptProps = Pick<
  BreetCheckoutState,
  "receipt" | "handleClose"
>;

export type BreetCheckoutPaymentDetailsProps = Pick<
  BreetCheckoutState,
  "quote" | "copied" | "copyAddressToClipboard" | "paymentStatus" | "pollError"
> &
  Pick<BreetCheckoutPayment, "address">;
