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
