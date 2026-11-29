import { publicFileManifest } from "@/lib/public-file-manifest";

const PUBLIC_FILES = new Set<string>(publicFileManifest);

export function getMediaUrl(key: string | null | undefined): string {
  if (!key) return "";

  if (
    key.startsWith("http://") ||
    key.startsWith("https://") ||
    key.startsWith("blob:") ||
    key.startsWith("data:") ||
    key.startsWith("/api/s3/image")
  ) {
    return key;
  }

  // Root paths are files in public/; anything else (e.g. stale /Support.png) has no S3 object.
  if (key.startsWith("/")) {
    return PUBLIC_FILES.has(key) ? key : "";
  }

  // Cause covers, wishlist covers and wishlist item photos all go through the
  // same processed presentation: rendered once with sharp, cached on disk, and
  // served as bytes the Next.js optimizer can resize. This is what makes the
  // LiveCampaigns and LiveSpotlight covers load instantly, and it now applies
  // to every wishlist image too.
  const isProcessedImage =
    (key.startsWith("uploads/causes/") ||
      key.startsWith("uploads/wishlists/") ||
      key.startsWith("uploads/wishlist-items/")) &&
    key.includes("/images/");
  const presentation = isProcessedImage ? "&presentation=clean-v3" : "";
  return `/api/s3/image?key=${encodeURIComponent(key)}${presentation}`;
}

/**
 * Checks if a resolved media URL should skip the Next.js image optimizer.
 * The optimizer cannot follow /api/s3/image redirects, and S3 hosts vary by
 * bucket/region so they are safer rendered as-is. Streaming presentations
 * (clean-v3) return bytes directly, so the optimizer CAN consume those.
 */
export function isProxyMediaUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith("/api/s3/image")) {
    return !url.includes("presentation=");
  }

  try {
    const hostname = new URL(url).hostname;
    return (
      hostname.includes("amazonaws.com") || hostname.includes("cloudfront.net")
    );
  } catch {
    return false;
  }
}
