import type { PetitionSignFields } from "@/lib/schemas/petition-sign.schema";
import type {
  PetitionStatus,
  Category,
  subHeadings,
  subHeadingWithSubDescription,
} from "./common-types";
import type { usePetitionForm } from "@/hooks/use-petition-form";
import type { usePetitionSignForm } from "@/hooks/use-petition-sign-form";
import type { PetitionCopy } from "@/app/dashboard/petitions/_components/petition-copy";

export interface Petition {
  id: string;
  user_id: string;
  title: string;
  description: string;
  category: string;
  goal: number;
  raised: number;
  signatures?: number;
  status: PetitionStatus;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
  image?: string | null;
  days_active?: number | null;
  profiles?: {
    full_name: string;
    email?: string;
    profile_photo?: string | null;
    is_verified?: boolean;
  };
  sections?: { heading: string; description: string }[];
  multimedia?: string[];
  video_links?: string[];
}
export interface PetitionWithUser extends Petition {
  user: {
    name: string;
    email: string;
    sub_account_code?: string;
  };
}

export interface PetitionFormData {
  title: string;
  description: string;
  category: string;
  goal: string | number;
  coverImage: File | string | null;
  image?: string;
  multimedia?: (File | string)[];
  sections?: { heading: string; description: string }[];
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  video_links?: string[];
}
export interface PetitionFilterOptions {
  category?: string;
  categories?: string[];
  limit?: number;
  offset?: number;
  search?: string;
  sortBy?: "recommended" | "latest" | "most-funded" | "ending-soon";
  verifiedOnly?: boolean;
}

export type SocialLinks = {
  twitter: string;
  facebook: string;
  instagram: string;
  linkedin: string;
};

export interface PetitionDropdownProps {
  petitionId: string;
}

export interface PetitionFilterCategory {
  id: string;
  name: string;
}

export interface PetitionsFilterProps {
  categories: PetitionFilterCategory[];
  selectedCategory: string;
}

export interface PetitionsListProps {
  category: string;
  page: number;
  pageSize: number;
}

export type MyPetitionCardProps = {
  petition: {
    id: string;
    title: string;
    category: string | null;
    status: string;
    goal: number;
    signatures: number;
    created_at: Date | string;
    rejection_reason?: string | null;
  };
};

export type PetitionCardProps = {
  id: string;
  title: string;
  percent: number;
  signatures: number;
  goal: number;
  organiser?: string | null;
  daysLeft?: number | null;
  /** Server-rendered initial saved state for this petition. */
  initialBookmarked?: boolean;
  /** Opens a sign dialog instead of following the card link. */
  onSignClick?: () => void;
};

export type PetitionFormApi = ReturnType<typeof usePetitionForm>;

export type PetitionSignFormApi = ReturnType<typeof usePetitionSignForm>;

/** Props of the petition wizard steps that edit the basic fields and dates. */
export type PetitionFieldsStepProps = Pick<
  PetitionFormApi,
  "form" | "errors" | "setFormFields"
> & { copy: PetitionCopy };

export type PetitionStoryStepProps = Pick<
  PetitionFormApi,
  "form" | "addSection" | "removeSection" | "updateSection"
> & { copy: PetitionCopy };

export type PetitionMediaStepProps = Pick<
  PetitionFormApi,
  | "form"
  | "errors"
  | "uploadCover"
  | "removeCover"
  | "uploadGallery"
  | "removeGalleryFile"
  | "setVideoLink"
  | "addVideoLink"
  | "removeVideoLink"
> & { copy: PetitionCopy };

export type SignFormFieldsProps = Pick<
  PetitionSignFormApi,
  "form" | "errors" | "setFormFields"
> & {
  /** Keeps element ids unique when two forms share a page. */
  idPrefix: string;
  disabled?: boolean;
};

export type PetitionHeaderProps = {
  title: string;
  category: string;
  createdAt: string;
  creatorName?: string;
  creatorHref?: string | null;
  status: string;
  socials: SocialLinks;
};

export type PetitionMediaProps = {
  title: string;
  cover?: string | null;
  media: string[];
};

export type PetitionProgressCardProps = {
  petitionId: string;
  title: string;
  url: string;
  signatures: number;
  goal: number;
  daysLeft: number | null;
};

export type PetitionStoryProps = {
  description?: string | null;
  sections?: { heading: string; description: string }[];
  videoLinks: string[];
};

export type MediaErrors = { coverImage?: string; multimedia?: string };

export type SignPetitionInput = PetitionSignFields & { petitionId: string };

export type PetitionDecisionResult = { success: boolean; error?: string };

type AdminPetitionProfiles = {
  full_name: string | null;
  email: string | null;
  profile_photo: string | null;
};

export type AdminPetitionRow = {
  id: string;
  title: string;
  category: string;
  goal: number;
  raised: number;
  status: string;
  rejection_reason: string | null;
  image: string | null;
  created_at: Date;
  updated_at: Date;
  user_id: string;
  profiles: AdminPetitionProfiles;
};

export type AdminPetitionEdit = Omit<AdminPetitionRow, "raised"> & {
  original_petition_id: string;
  description: string;
  multimedia: string[];
  video_links: string[];
  days_active: number | null;
  user: {
    fullName: string | null;
    email: string | null;
    profilePhoto: string | null;
  };
  petition_edit_sections: {
    id: string;
    heading: string;
    description: string;
  }[];
};
