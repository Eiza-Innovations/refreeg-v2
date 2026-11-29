import { uploadFileWithPresign } from "@/lib/s3/upload-client";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

// Phone photos land at 3-8MB; a wishlist card renders at 80px. Downscaling
// client-side keeps the stored original (and every future download) small.
const MAX_UPLOAD_DIMENSION = 1600;
const DOWNSCALE_THRESHOLD_BYTES = 1.5 * 1024 * 1024;

export const WISHLIST_IMAGE_ACCEPT = IMAGE_TYPES.join(",");

async function downscaleImage(file: File): Promise<File> {
  // Animated GIFs and already-small files upload untouched.
  if (
    typeof document === "undefined" ||
    file.type === "image/gif" ||
    file.size <= DOWNSCALE_THRESHOLD_BYTES
  ) {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(
      1,
      MAX_UPLOAD_DIMENSION / Math.max(bitmap.width, bitmap.height),
    );
    if (scale >= 1) {
      bitmap.close();
      return file;
    }

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), "image/jpeg", 0.82),
    );
    // The downscale must actually pay for itself before we swap the file.
    if (!blob || blob.size >= file.size) return file;

    const baseName = file.name.replace(/\.[^.]+$/, "") || "wishlist-image";
    return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
  } catch {
    // Canvas or bitmap support missing: upload the original rather than fail.
    return file;
  }
}

export async function uploadWishlistItemImage(file: File, entityId?: string) {
  if (!IMAGE_TYPES.includes(file.type)) {
    return {
      success: false as const,
      error: "Use a JPG, PNG, WebP or GIF image",
    };
  }
  if (file.size === 0 || file.size > MAX_IMAGE_BYTES) {
    return { success: false as const, error: "Images stay under 10MB" };
  }

  try {
    const uploadable = await downscaleImage(file);
    const { key } = await uploadFileWithPresign(uploadable, {
      entityType: "wishlist-items",
      mediaType: "images",
      entityId,
    });
    return { success: true as const, key };
  } catch (error) {
    return {
      success: false as const,
      error:
        error instanceof Error
          ? error.message
          : "Upload failed. Please try again.",
    };
  }
}
