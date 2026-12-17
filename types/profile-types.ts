import type { ReactNode } from "react";
import type { KycStatus } from "@/types/kyc-types";
export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  first_name?: string | null;
  last_name?: string | null;
  username?: string | null;
  display_name?: string | null;
  phone: string | null;
  location?: string | null;
  donation_preference?: string | null;
  account_number: string | null;
  bank_name: string | null;
  account_name: string | null;
  sub_account_code: string | null;
  payout_country?: string | null;
  flutterwave_sub_account_id: string | null;
  profile_photo: string | null;
  is_blocked: boolean;
  created_at: string;
  updated_at: string;
  referral_code?: string | null;
  country_of_residence?: string;
  date_of_birth?: string;
  bvn?: number;
  nin?: number;
  pin?: number;
  is_verified?: boolean;
  total_points?: number;
  interests?: string[];
  followers_count?: number;
  following_count?: number;
  causes_count?: number;
  account_type?:
    | "individual"
    | "creator"
    | "non-profit"
    | "organization"
    | "community"
    | "developer";
  gender?: string | null;
  bio: string | null;
  solana_wallet?: string | null;
  crypto_wallets?: unknown;
  social_media?: {
    twitter?: string | null;
    facebook?: string | null;
    instagram?: string | null;
    linkedin?: string | null;
  };
  twitter_url?: string | null;
  facebook_url?: string | null;
  instagram_url?: string | null;
  linkedin_url?: string | null;
}

export interface OnboardingProfileData {
  firstName: string;
  lastName: string;
  displayName?: string;
  username: string;
  bio?: string;
  location: string;
  phone: string;
  email: string;
  profilePhoto?: File | string | null;
  accountType: string;
  gender?: string;
}

export interface OrganizationPreferences {
  donationNotifications: boolean;
  teamDigest: boolean;
  publicProfile: boolean;
  [key: string]: boolean;
}

export interface OrganizationOnboardingData {
  name: string;
  phone?: string;
  address?: string;
  industry?: string;
  logoUrl?: string;
  preferences: OrganizationPreferences;
}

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
  error?: string;
  isAmount?: boolean;
};

export type VerificationCardData = {
  status: KycStatus;
  notes: string | null;
} | null;

export interface OrganizationVerificationCardData {
  verificationStatus: string | null;
  note: string | null;
}

export interface ProfilePhotoEditorProps {
  profile: Profile;
}

export interface EditProfileFormProps {
  profile: Profile;
}

export interface ContactCardProps {
  email: string | null;
  phone: string | null;
}

export interface ContactRowProps {
  label: string;
  value: string | null;
  fallback: string;
}

export interface GivingAppearanceCardProps {
  profile: Profile;
}

export interface VerificationCardProps {
  kyc: VerificationCardData;
  organization: OrganizationVerificationCardData;
}

export interface VerificationActionProps {
  href: string;
  children: ReactNode;
  verified?: boolean;
}

export interface ProfileOverviewHeaderProps {
  fullName: string;
  profilePhoto: string | null;
  isVerified: boolean;
  accountType?: string | null;
  location?: string | null;
  createdAt: string;
  username?: string | null;
}

export interface ActivityStatsProps {
  stats: ActivityStat[];
}

export interface PersonalDetailsCardProps {
  fullName: string | null;
  displayName: string | null;
  username?: string | null;
  gender?: string | null;
  accountType?: string | null;
  location?: string | null;
}

export type DetailRow = {
  label: string;
  value: string | null | undefined;
  isPrivate?: boolean;
};

export interface InterestsCardProps {
  profile: Profile;
}

export type ProfileUpdateResult =
  { success: true; data: Profile } | { success: false; error: string };

export interface ProfileEditFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  placeholder?: string;
  help?: ReactNode;
}

export type AppearanceMode = "named" | "anonymous";

export interface EmailCardProps {
  email: string;
}

export interface AppearanceOptionProps {
  selected: boolean;
  onSelect: () => void;
  title: string;
  description: string;
  disabled?: boolean;
}
