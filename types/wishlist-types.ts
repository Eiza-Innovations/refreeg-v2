import type { AllocationPart } from "@/lib/wishlist/commission";
import type {
  ContributeFormState,
  OverfundState,
  PaymentProvider,
} from "@/lib/wishlist/contribute-helpers";

export interface Wishlist {
  id: string;
  user_id: string;
  title: string;
  slug: string;
  message: string | null;
  status: string;
  is_public: boolean;
  created_at: string;
  updated_at: string;
}

export interface WishlistItem {
  id: string;
  wishlist_id: string;
  name: string;
  price: number;
  contributed: number;
  note: string | null;
  image_url?: string | null;
  sort_order: number;
  funded_at: string | null;
  created_at: string;
  updated_at: string;
  /** Commission pricing version: 1 = legacy (no commission), 2 = retired markup, 3 = deduction. */
  pricing_version?: number | null;
  /** Commission rate in basis points (500 = 5%). 0 for legacy/fully-funded. */
  commission_rate_bps?: number | null;
  /** Materialized deduction commission budget C (naira). 0 for legacy rows. */
  commission_amount?: number | null;
  /** Gross funding target T (naira); equals `price` under the deduction model. Null on legacy rows; readers fall back to `price`. */
  funding_target?: number | null;
  /** Exempt legacy gross funding L before commission activation (naira). */
  legacy_net_baseline?: number | null;
  /** Creator net allocated from commission-era gifts (expected, naira). */
  net_allocated?: number | null;
  /** Commission collected from commission-era gifts (naira). */
  commission_collected?: number | null;
}

export interface WishlistContribution {
  id: string;
  item_id: string;
  user_id: string | null;
  amount: number;
  name: string | null;
  email: string;
  message: string | null;
  is_anonymous: boolean;
  status: string;
  paystack_reference: string | null;
  payment_provider: string;
  created_at: string;
  /** Commission-era payment ledger (nullable for legacy rows). */
  owner_user_id?: string | null;
  wishlist_id?: string | null;
  creator_net?: number | null;
  commission?: number | null;
  service_fee?: number | null;
  quoted_processor_fee?: number | null;
  actual_processor_fee?: number | null;
  total_charged?: number | null;
  pricing_version?: number | null;
  destination_snapshot?: string | null;
  settlement_flagged?: boolean | null;
}

export interface WishlistWithItems extends Wishlist {
  items: WishlistItem[];
}

export type WishlistOwnerPayoutState = "ready" | "kyc_pending" | "bank_missing";

export interface WishlistContributor {
  id: string;
  itemName: string;
  amount: number;
  name: string | null;
  message: string | null;
  isAnonymous: boolean;
  createdAt: string | null;
}

export interface WishlistContributionData {
  amount: number;
  name?: string;
  email: string;
  message?: string;
  isAnonymous: boolean;
}

export interface WishlistGiftSummary {
  itemName: string;
  amount: number;
  giverName: string;
  wishlistTitle: string;
  sharePath: string | null;
  createdAt: string | null;
  /** Overflow gifting: the other items the same charge finished funding. */
  splits?: { itemName: string; amount: number }[];
}

/** How one charge would be shared across open wishlist items. */
export interface OverflowSplitQuote {
  parts: { itemId: string; itemName: string; amount: number }[];
  residue: number;
  capacity: number;
}

export interface PublicWishlistSummary {
  id: string;
  title: string;
  slug: string;
  created_at: string | null;
  item_count: number;
  funded_count: number;
  contributed_total: number;
  target_total: number;
  /** Sum of materialized commission budgets across items (wishlist commission revenue potential). */
  commission_total: number;
  /** Sum of creator net allocated from commission-era gifts (expected, not settled). */
  net_allocated_total: number;
  preview_images: string[];
}

/** Public, active wishlist for the /wishlist landing carousel. */
export interface DiscoverableWishlist extends PublicWishlistSummary {
  ownerUsername: string;
  ownerName: string | null;
}

export interface WishlistGiftAttempt {
  email: string;
  giverName: string;
  itemName: string;
  wishlistTitle: string;
  wishlistUrl: string;
  attemptedAt: string;
}

export interface WishlistGiftEntry {
  id: string;
  itemName: string;
  wishlistTitle: string;
  wishlistPath: string | null;
  amount: number;
  giverName: string | null;
  isAnonymous: boolean;
  createdAt: string | null;
}

export interface WishlistOwnerSnapshot {
  id: string;
  fullName: string | null;
  username: string | null;
  email: string | null;
  phone?: string | null;
  subAccountCode: string | null;
  flutterwaveSubAccountId: string | null;
  accountNumber: string | null;
  bankName: string | null;
  payoutCountry: string | null;
}
/** Quoted allocation used for the provider split and payment intent. */
export interface WishlistGiftQuote {
  parts: (AllocationPart & { itemName: string })[];
  grossTotal: number;
  netTotal: number;
  commissionTotal: number;
  residue: number;
  capacity: number;
  wishlistId: string;
  targetItemId: string;
  /** Pricing-era snapshot of the target item (1 legacy, 2 retired markup, 3 deduction). */
  pricingVersion: number;
}

export interface WishlistReadiness {
  signedIn: boolean;
  username: string | null;
  payoutState: WishlistOwnerPayoutState;
  kycVerified: boolean;
  bankAdded: boolean;
  blockMessage?: string | null;
}

export interface WishlistDetailPayload {
  wishlist: WishlistWithItems;
  ownerUsername: string;
  ownerName: string | null;
  ownerPhotoUrl: string | null;
  viewerIsOwner: boolean;
  ownerPayoutReady: boolean;
  ownerPayoutState: WishlistOwnerPayoutState;
  givers: WishlistContributor[];
}

export interface WishlistActionResult<T = undefined> {
  success: boolean;
  error?: string;
  status?: number;
  data?: T;
}

export interface WishlistQuotePayload {
  quote: OverflowSplitQuote;
  breakdown: {
    amount: number;
    serviceFee: number;
    providerFee: number;
    commission: number;
    creatorNet: number;
    total: number;
  };
}

export interface WishlistUserListPayload {
  username: string | null;
  wishlists: WishlistWithItems[];
}

export type WishlistDiscoverSort = "newest" | "popular";

export interface WishlistDiscoverPage {
  wishlists: DiscoverableWishlist[];
  total: number;
}

export interface WishlistContributionRow {
  id: string;
  amount: unknown;
  name: string | null;
  message: string | null;
  is_anonymous: boolean | null;
  created_at: Date | string | null;
  user_id: string | null;
  user: {
    displayName: string | null;
    fullName: string | null;
    username: string | null;
    donationPreference: string | null;
  } | null;
  item: { name: string } | null;
}

export interface WishlistPaymentQuoteSnapshot {
  wishlistId: string;
  ownerUserId: string;
  creatorNet: number;
  commission: number;
  serviceFee: number;
  quotedProcessorFee: number;
  totalCharged: number;
  pricingVersion: number;
  destinationSnapshot: string | null;
}

export interface PreparedMobileWishlistPayment {
  owner: WishlistOwnerSnapshot;
  quote: WishlistGiftQuote;
  serviceFee: number;
  providerFee: number;
  totalCharge: number;
  wishlistCommission: number | undefined;
  subaccounts: { subaccount: string; share: number }[] | undefined;
}

export interface ItemActionResult {
  success: boolean;
  error?: string;
  data?: WishlistItem;
}

export interface CreateWishlistInput {
  title: string;
  message?: string;
  isPublic?: boolean;
}

export interface UpdateWishlistInput {
  title?: string;
  message?: string;
  isPublic?: boolean;
  status?: "active" | "archived";
}

export interface AddWishlistItemInput {
  name: string;
  price: number;
  note?: string;
  imageUrl?: string | null;
}

export interface UpdateWishlistItemInput {
  name?: string;
  price?: number;
  note?: string;
  imageUrl?: string | null;
  sort_order?: number;
}

export interface WishlistPaymentIntentInput {
  itemId: string;
  userId: string | null;
  amount: number;
  name: string;
  email: string;
  isAnonymous: boolean;
  message: string;
  paymentProvider: "paystack" | "flutterwave";
  quote?: WishlistPaymentQuoteSnapshot;
}

export interface PrepareMobileWishlistPaymentInput {
  wishlistItemId: string;
  amount: number;
  isInternational: boolean;
}

export interface RecordMobileWishlistIntentInput {
  reference: string;
  itemId: string;
  userId: string;
  amount: number;
  name: string;
  email: string;
  isAnonymous: boolean;
  message: string;
  prepared: PreparedMobileWishlistPayment;
}

export interface ResolveGiverDisplayInput {
  is_anonymous: boolean | null;
  user_id: string | null;
  name: string | null;
  user: WishlistContributionRow["user"];
}

export interface PublicWishlistSummarySource {
  id: string;
  title: string;
  slug: string;
  created_at: Date | string | null;
  items: {
    price: unknown;
    contributed: unknown;
    funded_at: Date | string | null;
    image_url: string | null;
    funding_target?: unknown;
    commission_amount?: unknown;
    net_allocated?: unknown;
  }[];
}

export interface WishlistGiftContributionRow extends WishlistContributionRow {
  item: {
    name: string;
    wishlist: {
      title: string;
      slug: string;
      user: { username: string | null };
    };
  } | null;
}

export interface ContributeFormPanelProps {
  wishlistTitle: string;
  itemName: string;
  amount: number;
  form: ContributeFormState;
  overfund: OverfundState;
  remaining: number;
  busy: boolean;
  amountError?: string;
  messageError?: string;
  showName: boolean;
  showEmail: boolean;
  signInHref?: string;
  nameError?: string;
  emailError?: string;
  onName: (value: string) => void;
  onEmail: (value: string) => void;
  showFallback: boolean;
  onPreset: (value: number | "other") => void;
  onOther: (value: string) => void;
  onAnonymous: (checked: boolean) => void;
  onMessage: (value: string) => void;
  onProvider: (provider: PaymentProvider) => void;
  onReview: () => void;
  onFallbackSwitch: (provider: PaymentProvider) => void;
  onFallbackRetry: () => void;
}

export interface ConfirmGiftPanelProps {
  itemName: string;
  amount: number;
  serviceFee: number;
  providerFee: number;
  giverName: string;
  receiptEmail?: string;
  form: ContributeFormState;
  overfund: OverfundState;
  busy: boolean;
  showFallback: boolean;
  onConfirm: () => void;
  onBack: () => void;
  onFallbackSwitch: (provider: PaymentProvider) => void;
  onFallbackRetry: () => void;
}

export interface GiftContactFieldsProps {
  form: { name: string; email: string };
  showName: boolean;
  showEmail: boolean;
  nameError?: string;
  emailError?: string;
  disabled: boolean;
  onName: (value: string) => void;
  onEmail: (value: string) => void;
}

export type WishlistGiftClaimRequestResult =
  { success: true } | { success: false; error: string };

export type WishlistGiftClaimResult =
  { success: true; count: number } | { success: false; error: string };
