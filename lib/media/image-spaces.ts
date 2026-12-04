import { CAUSE_COVER_HEIGHT, CAUSE_COVER_WIDTH } from "@/lib/media/cause-cover";
import type { ImageSpace } from "@/types/image-crop-types";

const landscape = {
  aspect: CAUSE_COVER_WIDTH / CAUSE_COVER_HEIGHT,
  outputWidth: CAUSE_COVER_WIDTH,
  outputHeight: CAUSE_COVER_HEIGHT,
  previewClass: "w-full max-w-sm rounded-xl",
};

export const imageSpaces = {
  causeCover: { ...landscape, label: "Campaign cover" },
  causeGallery: { ...landscape, label: "Campaign gallery" },
  petitionCover: { ...landscape, label: "Petition cover" },
  petitionGallery: { ...landscape, label: "Petition gallery" },
  email: { ...landscape, label: "Email image" },
  avatar: {
    label: "Profile photo",
    aspect: 1,
    outputWidth: 800,
    outputHeight: 800,
    previewClass: "w-32 rounded-full",
  },
  logo: {
    label: "Organization logo",
    aspect: 1,
    outputWidth: 512,
    outputHeight: 512,
    previewClass: "w-32 rounded-2xl",
  },
  wishlistItem: {
    label: "Wishlist item",
    aspect: 4 / 3,
    outputWidth: 1600,
    outputHeight: 1200,
    previewClass: "w-full max-w-xs rounded-xl",
  },
  proof: {
    label: "Proof gallery",
    aspect: 1,
    previewClass: "w-40 rounded-lg",
  },
} satisfies Record<string, ImageSpace>;
