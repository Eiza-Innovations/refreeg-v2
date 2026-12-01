import { createHmac, timingSafeEqual } from "crypto";
import { appUrl } from "@/lib/email/announcement-content";

/**
 * Its own secret, not AUTH_SECRET, so rotating the login secret never breaks
 * unsubscribe links in emails people already have.
 */
function secret() {
  const value = process.env.UNSUBSCRIBE_SECRET;
  if (!value) throw new Error("UNSUBSCRIBE_SECRET is not set");
  return value;
}

const unsubscribeToken = (userId: string) =>
  createHmac("sha256", secret()).update(userId).digest("base64url");

export function isValidUnsubscribeToken(userId: string, token: string) {
  const expected = Buffer.from(unsubscribeToken(userId));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** The link in the footer and the List-Unsubscribe header. */
export const unsubscribeUrl = (userId: string) =>
  `${appUrl()}/api/mail/unsubscribe?u=${userId}&t=${unsubscribeToken(userId)}`;
