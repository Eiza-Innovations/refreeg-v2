import type { DonationStatus } from "./common-types";

export interface Donation {
  id: string;
  cause_id: string;
  user_id: string | null;
  amount: number;
  name: string;
  email: string;
  message: string | null;
  is_anonymous: boolean;
  status: DonationStatus;
  receipt_url: string | null;
  created_at: string;
}

export interface DonationWithCause extends Donation {
  cause: {
    title: string;
    category: string;
    status: string | null;
    slug: string | null;
  };
}

export interface CreateCryptoDonationParams {
  cause_id: string;
  user_id?: string | null;
  amount_in_naira: number;
  amount_in_crypto: number;
  status: string;
  tx_hash?: string | null;
  tx_signature: string;
  donor_wallet_address?: string | null;
  recipient_address: string;
  network: string;
  currency: string;
}

export type CauseDonationEmailInput = {
  causeId: string;
  amount: number;
  donorId?: string | null;
  donorName?: string | null;
  donorEmail?: string | null;
  donorMessage?: string | null;
  reference?: string | null;
  isAnonymous?: boolean;
};

export interface CreateSubscriptionData {
  user_id?: string;
  cause_id: string;
  paystack_subscription_code: string;
  paystack_email_token?: string;
  amount: number;
  interval: string;
  status?: string;
}
