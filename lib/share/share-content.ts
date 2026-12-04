import type {
  ShareCopy,
  ShareEntityType,
  SharePlatform,
} from "@/types/share-types";

/** Campaign links carry the sharer's referral code. */
export function referralUrl(url: string, refCode?: string): string {
  if (!refCode) return url;
  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}ref_v1=${encodeURIComponent(refCode)}`;
}

/** A campaign QR code goes straight to the donate page. Takes the address
 * before any query string is added. */
export function donateUrl(url: string): string {
  return url.endsWith("/donate") ? url : `${url.replace(/\/$/, "")}/donate`;
}

export function shareCopy(
  entityType: ShareEntityType,
  entityId: string,
  title: string,
): ShareCopy {
  const isCause = entityType === "cause";

  return {
    dialogTitle: isCause ? "Share this cause" : "Share this petition",
    dialogDescription: isCause
      ? "Inspire others to care. ❤️"
      : "Help amplify this petition. ❤️",
    qrText: isCause
      ? "Scan to donate directly to this cause"
      : "Scan to sign this petition",
    qrDownloadName: `${entityType}-qr-${entityId}.png`,
    qrShareTitle: `${isCause ? "Donate to" : "Sign"} ${title}`,
    qrShareText: `Scan this QR to ${isCause ? "donate to" : "sign"} ${title} on RefreeG`,
  };
}

export function shareMessage(
  entityType: ShareEntityType,
  shareUrl: string,
): string {
  return entityType === "cause"
    ? `Please donate to my cause on RefreeG 🌍✨: ${shareUrl}`
    : `Please sign my petition on RefreeG ✍️💡: ${shareUrl}`;
}

/** Instagram has no web share address, so it is not listed. */
export function platformShareUrl(
  platform: Exclude<SharePlatform, "instagram">,
  message: string,
  shareUrl: string,
): string {
  const text = encodeURIComponent(message);

  return {
    whatsapp: `https://wa.me/?text=${text}`,
    twitter: `https://twitter.com/intent/tweet?text=${text}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`,
  }[platform];
}
