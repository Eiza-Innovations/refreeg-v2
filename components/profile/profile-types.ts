import type {
  PublicWishlistSummary,
  WishlistGiftEntry,
} from "@/types/wishlist-types";

export type ProfileTabId = "wishlists" | "donations" | "petitions" | "causes";

export type GivingEntry = {
  id: string;
  kind: "cause" | "wishlist";
  title: string;
  context: string;
  href: string | null;
  amount: number;
  giverLabel: string;
  isAnonymous: boolean;
  createdAt: string | null;
};

export type ProfileStat = {
  label: string;
  value: string;
  sub?: string;
};

export type ProfileTab = {
  id: ProfileTabId;
  label: string;
  count: number;
};

export interface PublicProfileProps {
  profile: any;
  causes: any[];
  donations: any[];
  wishlistGifts: WishlistGiftEntry[];
  petitions: any[];
  wishlists: PublicWishlistSummary[];
  username: string;
  isOwner: boolean;
}

export type ActivityStat = {
  label: string;
  value: string;
  available: boolean;
};

export type VerificationCardData = {
  status: "approved" | "pending" | "in_progress" | "rejected" | "resubmitted";
  notes: string | null;
} | null;

export interface OrganizationVerificationCardData {
  verificationStatus: string | null;
  note: string | null;
}
