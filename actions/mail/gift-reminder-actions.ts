"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/api/rate-limit";
import { wishlistPublicPath } from "@/lib/wishlist/slug";
import { getBaseURL } from "@/lib/utils";
import * as mail from "@/services/mail";
import type { WishlistGiftAttempt } from "@/types";

const HOUR_MS = 60 * 60 * 1000;

/** A name, not a sentence or a link, since it lands in someone's inbox. */
const giverNameSchema = z
  .string()
  .max(60)
  .regex(/^[\p{L}\p{M} '’-]*$/u)
  .catch("");

/**
 * Reminds a guest about an unfinished gift. Signed-out givers use this, so the
 * wording comes from the stored wishlist and sending is tightly limited.
 */
export async function sendWishlistGiftReminderEmail(
  attempt: WishlistGiftAttempt,
) {
  const email = z.string().email().safeParse(attempt.email);
  const path = z
    .string()
    .url()
    .transform((url) => new URL(url).pathname.match(/^\/([^/]+)\/w\/([^/]+)$/))
    .safeParse(attempt.wishlistUrl);
  if (!email.success || !path.success || !path.data) {
    return { success: false, error: "Invalid reminder" };
  }

  const request = { headers: await headers() };
  const byVisitor = checkRateLimit(request, {
    namespace: "gift-reminder-visitor",
    limit: 3,
    windowMs: HOUR_MS,
  });
  const byRecipient = checkRateLimit(request, {
    namespace: "gift-reminder-recipient",
    identifier: email.data.toLowerCase(),
    limit: 1,
    windowMs: 24 * HOUR_MS,
  });
  if (byVisitor.limited || byRecipient.limited) {
    return { success: false, error: "Too many reminders" };
  }

  const [, ownerUsername, slug] = path.data;
  const wishlist = await prisma.wishlists.findFirst({
    where: { slug, deleted_at: null, user: { username: ownerUsername } },
    select: {
      title: true,
      items: { where: { name: attempt.itemName }, select: { name: true } },
    },
  });
  if (!wishlist?.items[0]) return { success: false, error: "Invalid reminder" };

  return mail.sendWishlistGiftReminderEmail({
    email: email.data,
    giverName: giverNameSchema.parse(attempt.giverName),
    itemName: wishlist.items[0].name,
    wishlistTitle: wishlist.title,
    wishlistUrl: `${getBaseURL()}${wishlistPublicPath({ ownerUsername, slug })}`,
    attemptedAt: attempt.attemptedAt,
  });
}
