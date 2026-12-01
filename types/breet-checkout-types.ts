export type BreetCheckout = {
  causeId: string;
  donorId: string | null;
  address: string;
  startedAt: number;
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
