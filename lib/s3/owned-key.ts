import type { S3EntityType } from "@/types/s3-types";

export function isOwnUploadKey(
  key: unknown,
  entityType: S3EntityType,
  userId: string,
  entityId?: string,
): key is string {
  if (typeof key !== "string" || !userId) return false;
  if (
    key.includes("\0") ||
    key.includes("\\") ||
    key.includes("?") ||
    key.includes("#") ||
    key.includes("%") ||
    key.includes("..")
  ) {
    return false;
  }

  const prefix = [
    "uploads",
    entityType,
    userId,
    ...(entityId ? [entityId] : []),
  ]
    .join("/")
    .concat("/");

  if (!key.startsWith(prefix) || key.length <= prefix.length) {
    return false;
  }

  const remainderSegments = key.slice(prefix.length).split("/");
  return remainderSegments.every(
    (segment) => segment.length > 0 && segment !== "." && segment !== "..",
  );
}

/**
 * Validates that a client-supplied media string either matches an already
 * persisted key on the entity or is a fresh upload under the caller's own prefix.
 */
export function assertOwnUploadOrExisting(
  value: string,
  entityType: S3EntityType,
  userId: string,
  allowedExisting: ReadonlySet<string> = new Set(),
  errorMessage = "Invalid campaign media upload key.",
): string {
  const trimmed = value.trim();
  if (
    allowedExisting.has(trimmed) ||
    isOwnUploadKey(trimmed, entityType, userId)
  ) {
    return trimmed;
  }
  throw new Error(errorMessage);
}
