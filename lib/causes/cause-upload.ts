import { randomUUID } from "crypto";
import {
  validateCauseCoverImage,
  validateCauseGalleryImage,
} from "@/lib/media/cause-cover";
import { assertOwnUploadOrExisting } from "@/lib/s3/owned-key";
import type { CauseFormData } from "@/types";

type UploadType = "cover" | "additional";

export async function uploadCauseFile(
  file: File,
  userId: string,
  causeId: string,
  type: UploadType,
): Promise<string> {
  if (file.type.startsWith("video/")) {
    throw new Error(
      "Video files must be uploaded via presigned URL before submit",
    );
  }

  if (type === "cover") {
    const validationError = await validateCauseCoverImage(file);
    if (validationError) throw new Error(validationError);
  } else if (file.type.startsWith("image/")) {
    const validationError = await validateCauseGalleryImage(file);
    if (validationError) throw new Error(validationError);
  }

  const ext = file.name.split(".").pop() || "file";
  const { uploadToS3, generateS3Key } = await import("@/lib/s3/s3-utils");

  const s3Key = generateS3Key({
    entityType: "causes",
    userId,
    entityId: causeId,
    mediaType: "images",
    filename: `${randomUUID()}_${type}.${ext}`,
  });

  try {
    await uploadToS3(Buffer.from(await file.arrayBuffer()), s3Key, file.type);
    return s3Key;
  } catch (error) {
    console.error("Error uploading file to S3:", error);
    throw error;
  }
}

/** Keeps a key the user already owns, or uploads a new file. */
export async function resolveCauseMedia(
  item: File | string,
  userId: string,
  causeId: string,
  type: UploadType,
  existingKeys?: ReadonlySet<string>,
): Promise<string> {
  if (typeof item === "string") {
    return assertOwnUploadOrExisting(item, "causes", userId, existingKeys);
  }
  return uploadCauseFile(item, userId, causeId, type);
}

export async function resolveCauseGallery(
  items: readonly (File | string)[] | undefined,
  userId: string,
  causeId: string,
  existingKeys?: ReadonlySet<string>,
): Promise<string[]> {
  if (!Array.isArray(items) || items.length === 0) return [];
  try {
    return await Promise.all(
      items.map((item) =>
        resolveCauseMedia(item, userId, causeId, "additional", existingKeys),
      ),
    );
  } catch (error) {
    console.error("Error uploading multimedia:", error);
    throw error;
  }
}

/** Keys already stored on a cause, which its owner may reuse in an edit. */
export function ownedMediaKeys(cause: {
  image: string | null;
  multimedia: unknown;
}): Set<string> {
  return new Set(
    [
      cause.image,
      ...(Array.isArray(cause.multimedia) ? cause.multimedia : []),
    ].filter((key): key is string => typeof key === "string" && key.length > 0),
  );
}

export async function resolveEditCover(
  causeData: Partial<CauseFormData>,
  userId: string,
  causeId: string,
  existingKeys: ReadonlySet<string>,
): Promise<string | null> {
  if (causeData.coverImage) {
    return resolveCauseMedia(
      causeData.coverImage,
      userId,
      causeId,
      "cover",
      existingKeys,
    );
  }
  return causeData.image
    ? assertOwnUploadOrExisting(causeData.image, "causes", userId, existingKeys)
    : null;
}
