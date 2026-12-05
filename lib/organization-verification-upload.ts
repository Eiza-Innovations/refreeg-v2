import { uploadFileWithPresign } from "@/lib/s3/upload-client";
import { ALLOWED_TYPES, MAX_BYTES } from "@/lib/s3/upload-policy";

export const VERIFICATION_DOC_TYPES = ALLOWED_TYPES.documents.filter(
  (type) => type !== "image/gif",
);
const MAX_DOC_BYTES = MAX_BYTES.documents;

export async function uploadVerificationDocument(file: File) {
  if (!VERIFICATION_DOC_TYPES.includes(file.type)) {
    return {
      success: false as const,
      error: "Documents must be a PDF, JPG, PNG, or WebP file.",
    };
  }
  if (file.size === 0 || file.size > MAX_DOC_BYTES) {
    return {
      success: false as const,
      error: `Documents must be smaller than ${MAX_DOC_BYTES / (1024 * 1024)} MB.`,
    };
  }

  try {
    const { key } = await uploadFileWithPresign(file, {
      entityType: "organizations",
      mediaType: "documents",
    });
    return { success: true as const, key };
  } catch (error) {
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Upload failed.",
    };
  }
}
