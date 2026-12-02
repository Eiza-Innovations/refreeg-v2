import type {
  S3EntityRule,
  S3EntityType,
  S3MediaType,
  S3ReadPolicy,
} from "@/types/s3-types";

const S3_ENTITY_RULES: Record<S3EntityType | "wishlists", S3EntityRule> = {
  profiles: {
    allowUpload: true,
    ownedByUser: true,
    allowPrefixDelete: true,
    publicMediaTypes: ["images"],
  },
  kyc: {
    allowUpload: true,
    ownedByUser: true,
    allowPrefixDelete: true,
    publicMediaTypes: [],
    privateMediaTypes: ["images", "documents"],
    allowFlatPrivateKey: true,
  },
  causes: {
    allowUpload: true,
    ownedByUser: true,
    allowPrefixDelete: true,
    publicMediaTypes: ["images", "videos", "documents"],
  },
  petitions: {
    allowUpload: true,
    ownedByUser: true,
    allowPrefixDelete: true,
    publicMediaTypes: ["images", "videos"],
  },
  organizations: {
    allowUpload: true,
    ownedByUser: true,
    allowPrefixDelete: true,
    publicMediaTypes: ["images"],
    privateMediaTypes: ["documents"],
  },
  "wishlist-items": {
    allowUpload: true,
    ownedByUser: true,
    allowPrefixDelete: false,
    publicMediaTypes: ["images"],
  },
  // Announcement images; sent emails link to them, so they are never cleaned up.
  emails: {
    allowUpload: true,
    ownedByUser: false,
    allowPrefixDelete: false,
    publicMediaTypes: ["images"],
  },
  wishlists: {
    allowUpload: false,
    ownedByUser: false,
    allowPrefixDelete: false,
    publicMediaTypes: ["images"],
  },
};

export const UPLOAD_ALLOWED_ENTITY_TYPES: readonly S3EntityType[] = (
  Object.keys(S3_ENTITY_RULES) as (S3EntityType | "wishlists")[]
).filter(
  (entity): entity is S3EntityType => S3_ENTITY_RULES[entity].allowUpload,
);

export const OWNED_S3_ENTITY_TYPES: readonly S3EntityType[] = (
  Object.keys(S3_ENTITY_RULES) as (S3EntityType | "wishlists")[]
).filter(
  (entity): entity is S3EntityType => S3_ENTITY_RULES[entity].ownedByUser,
);

export const PREFIX_DELETABLE_ENTITY_TYPES: readonly S3EntityType[] = (
  Object.keys(S3_ENTITY_RULES) as (S3EntityType | "wishlists")[]
).filter(
  (entity): entity is S3EntityType => S3_ENTITY_RULES[entity].allowPrefixDelete,
);

export function hasUnsafeKeySegments(key?: string): boolean {
  if (!key || key.includes("\0") || key.includes("\\")) return true;
  return key.split("/").some((segment) => segment === "." || segment === "..");
}

function isSafeReadSegment(segment: string): boolean {
  if (
    !segment ||
    segment === "." ||
    segment === ".." ||
    segment.includes("\\") ||
    segment.includes("\0") ||
    segment.includes("?") ||
    segment.includes("#")
  ) {
    return false;
  }
  try {
    const decoded = decodeURIComponent(segment);
    if (
      decoded === "." ||
      decoded === ".." ||
      decoded.includes("/") ||
      decoded.includes("\\") ||
      decoded.includes("\0") ||
      decoded.includes("?") ||
      decoded.includes("#")
    ) {
      return false;
    }
  } catch {
    // Allow literal non-percent names that cannot form traversal sequences.
  }
  return true;
}

/**
 * Classifies a candidate S3 read key for `/api/s3/image`. Rejects absolute URLs,
 * traversal segments, and unexpected paths; splits public media prefixes from
 * private owner/admin-only prefixes (`kyc`, `organizations/.../documents`).
 */
export function classifyS3ReadKey(rawKey: string): S3ReadPolicy | null {
  const trimmed = rawKey.trim();
  if (
    !trimmed ||
    trimmed.startsWith("/") ||
    trimmed.includes("://") ||
    trimmed.includes("?") ||
    trimmed.includes("#") ||
    hasUnsafeKeySegments(trimmed)
  ) {
    return null;
  }

  const parts = trimmed.split("/");
  if (
    parts[0] !== "uploads" ||
    parts.some((segment) => !isSafeReadSegment(segment))
  ) {
    return null;
  }

  const entityType = parts[1];
  const ownerId = parts[2];
  if (!entityType || !ownerId || !Object.hasOwn(S3_ENTITY_RULES, entityType)) {
    return null;
  }

  const rule = S3_ENTITY_RULES[entityType as S3EntityType | "wishlists"];

  if (rule.allowFlatPrivateKey && parts.length >= 4) {
    return { access: "private", entityType, ownerId, key: trimmed };
  }

  if (parts.length !== 5 && parts.length !== 6) {
    return null;
  }

  const mediaType = parts[parts.length - 2] as S3MediaType;

  if (rule.privateMediaTypes?.includes(mediaType)) {
    return { access: "private", entityType, ownerId, key: trimmed };
  }

  if (rule.publicMediaTypes.includes(mediaType)) {
    return { access: "public", entityType, ownerId, key: trimmed };
  }

  return null;
}

/**
 * Streams an upstream presigned S3 GET object directly to the HTTP client with
 * normalized Content-Type, Content-Length, and Cache-Control headers.
 */
export async function streamObjectBytes(
  signedUrl: string,
  cacheControl: string,
): Promise<Response | null> {
  const upstream = await fetch(signedUrl);

  if (!upstream.ok || !upstream.body) {
    return null;
  }

  const headers: Record<string, string> = {
    "Cache-Control": cacheControl,
  };
  const contentType = upstream.headers.get("content-type");
  if (contentType) headers["Content-Type"] = contentType;
  const contentLength = upstream.headers.get("content-length");
  if (contentLength) headers["Content-Length"] = contentLength;

  return new Response(upstream.body, { headers });
}
