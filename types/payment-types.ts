import type {
  PaymentProviderType,
  TransactionData,
} from "@/types/common-types";
import type {
  WishlistGiftSummary,
  WishlistOwnerSnapshot,
} from "@/types/wishlist-types";

export type PaymentProvider = PaymentProviderType;

/** Who pays Flutterwave's processing fee: the donor at checkout or RefreeG's merchant balance. */
export type FlutterwaveFeeBearer = "customer" | "merchant";

export interface PaymentBreakdownInput {
  amount: number;
  provider?: PaymentProvider;
  tipAmount?: number;
  isInternational?: boolean;
  /**
   * Wishlist commission total folded into RefreeG's split share (naira). 0 for
   * campaigns/pledges/tips so non-wishlist behaviour is unchanged. The creator
   * subaccount receives `amount - commission` (= net) at settlement.
   */
  commission?: number;
  flutterwaveFeeBearer?: FlutterwaveFeeBearer;
}

export interface PaymentFeeBreakdown {
  donationAmount: number;
  serviceFee: number;
  providerFee: number;
  tipAmount: number;
  /** Wishlist commission routed to RefreeG's split share (0 outside wishlists). */
  commission: number;
  totalCharge: number;
  platformNetShare: number;
  providerSplitCharge: number;
  isInternational: boolean;
  paystackChannels: readonly string[];
}

export type PaystackChargeResult =
  | { ok: true; reason: string; gift?: WishlistGiftSummary | null }
  | { ok: false; reason: string };

export interface VerifiedPaystackTx {
  subaccount?: { subaccount_code?: string };
  status?: string;
  amount?: number;
  currency?: string;
  channel?: string;
  metadata?: Record<string, string | number | boolean | undefined>;
}

/** A campaign checkout is either for a cause or for a bot API campaign. */
export type PaystackIntentTarget =
  { cause_id: string; user_id?: string | null } | { api_campaign_id: string };

export interface VerifyPaymentOutcome {
  verified: boolean;
  pending: boolean;
  gift?: WishlistGiftSummary | null;
}

export interface InitializePaymentOutcome {
  code: "overflow_split";
  quote: {
    parts: { itemId: string; itemName: string; amount: number }[];
    residue: number;
    capacity: number;
  };
}

export interface UsePaymentReturn {
  initializePayment: (
    data: TransactionData,
  ) => Promise<InitializePaymentOutcome | void>;
  initializePledgeCheckout: (input: {
    pledgeId: string;
    guestToken?: string | null;
  }) => Promise<void>;
  verifyPayment: (
    reference: string,
    provider?: PaymentProviderType,
    transactionId?: string,
  ) => Promise<VerifyPaymentOutcome>;
  isLoading: boolean;
  error: string | null;
}

export interface PaymentInitializeError extends Error {
  code?: string;
  fallbackAvailable?: boolean;
}

export type FlutterwaveTransactionMeta = Record<
  string,
  string | number | boolean | undefined
>;

export interface FlutterwaveVerifiedTransaction {
  id?: string | number;
  tx_ref?: string;
  status?: string;
  amount?: number | string;
  charged_amount?: number | string;
  currency?: string;
  customer?: {
    email?: string;
    name?: string;
  };
  meta?: FlutterwaveTransactionMeta;
}

export interface FlutterwaveChargeInput {
  txRef: string;
  transactionId?: string | number | null;
  verifiedTransaction?: FlutterwaveVerifiedTransaction | null;
}

export type FlutterwaveChargeResult =
  { ok: true; reason: string } | { ok: false; reason: string };

export interface FlutterwaveWebhookPayload {
  event?: string;
  data?: {
    id?: string | number;
    tx_ref?: string;
  };
}

export interface PaystackChargeResponse {
  status: string;
  reference: string;
  display_text?: string;
  account_number?: string;
  account_name?: string;
  bank?: { name?: string; [key: string]: unknown } | string | null;
  ussd_code?: string;
  expires_at?: string;
  url?: string;
  [key: string]: unknown;
}

export interface ProviderChargeSplitInput {
  amount: number;
  serviceFee?: number;
  providerFee?: number;
  tipAmount?: number;
  /** Wishlist commission to fold into RefreeG's split (naira); 0 outside wishlists. */
  commission?: number;
  isInternational?: boolean;
  channels?: string[];
  flutterwaveFeeBearer?: FlutterwaveFeeBearer;
}

export interface ProviderChargeSplitResult {
  totalCharge: number;
  platformNetShare: number;
  providerSplitCharge: number;
  serviceFee: number;
  providerFee: number;
  tipAmount: number;
  /** Wishlist commission included in RefreeG's split share. */
  commission: number;
  isInternational: boolean;
  channels: string[];
}

export interface PaymentProviderOption {
  id: PaymentProviderType;
  name: string;
  logo: string;
}

export interface GeoRegionResponse {
  country: string | null;
  isInternational: boolean | null;
}

export type ProviderSelectionReason =
  | "no_provider_available"
  | "paystack_unavailable"
  | "flutterwave_unavailable"
  | "channel_locked"
  | "split_readiness"
  | "international_pricing"
  | "local_pricing";

export interface OwnerSplitReadiness {
  hasPaystackSubaccount?: boolean;
  hasFlutterwaveSubaccount?: boolean;
  canProvisionFlutterwave?: boolean;
}

export interface SelectPaymentProviderInput {
  isInternational?: boolean;
  currency?: string | null;
  channel?: string | null;
  isRecurringPledge?: boolean;
  paystackAvailable?: boolean;
  flutterwaveConfigured?: boolean;
  ownerSubaccounts?: OwnerSplitReadiness;
  /** Creator is paid outside Nigeria, which only Flutterwave can split to. */
  ownerPayoutAbroad?: boolean;
}

export interface SelectPaymentProviderResult {
  primaryProvider: PaymentProviderType | null;
  fallbackProvider: PaymentProviderType | null;
  reason: ProviderSelectionReason;
}

export interface PaystackChargeAuthorizationInput {
  authorizationCode: string;
  email: string;
  amountNgn: number;
  serviceFeeNgn: number;
  transactionChargeNgn?: number;
  reference: string;
  causeId: string;
  subaccount?: string;
  bearer?: "account" | "subaccount";
  metadata: Record<string, string | number | boolean | undefined>;
}

export interface ResolvePayoutSubaccountInput {
  provider: PaymentProviderType;
  amountNaira: number;
  causeId?: string;
  wishlistOwner: WishlistOwnerSnapshot | null;
  ownerUser?: WishlistOwnerSnapshot | null;
}

export interface ProvisionFlutterwaveSubaccountOptions {
  resolveBankCode?: (bankName: string) => Promise<string | null>;
}

export interface ProvisionFlutterwaveSubaccountResult {
  subaccountId: string | null;
  error?: string;
}

export interface FlutterwaveSubaccountApiRecord {
  id?: string | number | null;
  subaccount_id?: string | number | null;
  account_number?: string | null;
  account_bank?: string | null;
}

export interface FlutterwaveApiErrorShape {
  response?: {
    status?: number;
    data?: {
      message?: string;
    };
  };
  message?: string;
}

export interface VerifyDonationPaymentInput {
  reference: string | null;
  txRef: string | null;
  transactionId: string | null;
  providerQuery: string | null;
  paymentStatus: string | null;
}
