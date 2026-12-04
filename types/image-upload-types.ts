import type { ImageSpace } from "@/types/image-crop-types";

export type AcceptProp = string | Record<string, string[]>;

export type ImageUploadProps = {
  onUpload: (files: File[]) => void;
  maxFiles?: number;
  accept?: AcceptProp;
  description?: string;
  space?: ImageSpace;
  enableCrop?: boolean;
  cropRequired?: boolean;
  /** `new` uses the current design system styling. */
  tone?: "default" | "new";
};
