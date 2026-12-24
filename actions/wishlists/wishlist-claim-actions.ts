"use server";

import { createHash, randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth/session-user";
import { checkRateLimit } from "@/lib/api/rate-limit";
import { wishlistGiftClaimSchema } from "@/lib/schemas/wishlist.schema";
import type {
  WishlistGiftClaimRequestResult,
  WishlistGiftClaimResult,
} from "@/types/wishlist-types";

const CLAIM_LIFETIME_MS = 10 * 60 * 1000;
const INVALID_CODE = "This code is invalid or expired. Request a new code.";

function claimIdentifier(userId: string, email: string) {
  return `wishlist-gift-claim:${userId}:${email.toLowerCase()}`;
}

function hashCode(code: string) {
  return createHash("sha256").update(code).digest("hex");
}

export async function requestWishlistGiftClaim(): Promise<WishlistGiftClaimRequestResult> {
  const session = await getSessionUser();
  if (!session) return { success: false, error: "Sign in to claim gifts." };

  const { limited } = checkRateLimit(
    {},
    {
      namespace: "wishlist-gift-claim-request",
      identifier: session.id,
      limit: 3,
      windowMs: CLAIM_LIFETIME_MS,
    },
  );
  if (limited) {
    return {
      success: false,
      error: "Please wait before requesting another code.",
    };
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.id },
      select: { email: true, isBlocked: true },
    });
    if (!user?.email || user.isBlocked) {
      return {
        success: false,
        error: "An active account with an email address is required.",
      };
    }

    const email = user.email.trim();
    const emailLimit = checkRateLimit(
      {},
      {
        namespace: "wishlist-gift-claim-email",
        identifier: email.toLowerCase(),
        limit: 3,
        windowMs: CLAIM_LIFETIME_MS,
      },
    );
    if (emailLimit.limited) {
      return {
        success: false,
        error: "Please wait before requesting another code.",
      };
    }

    // A purpose-bound, high-entropy code is stored only as a digest.
    // Do not use the account's emailVerified flag: some OAuth accounts lack it.
    const code = randomBytes(8).toString("hex");
    const identifier = claimIdentifier(session.id, email);
    const token = hashCode(code);
    await prisma.$transaction([
      prisma.verificationToken.deleteMany({ where: { identifier } }),
      prisma.verificationToken.create({
        data: {
          identifier,
          token,
          expires: new Date(Date.now() + CLAIM_LIFETIME_MS),
        },
      }),
    ]);

    const { sendWishlistGiftClaimEmail } = await import("@/services/mail");
    const sent = await sendWishlistGiftClaimEmail({ email, code });
    if (!sent.success || sent.skipped) {
      await prisma.verificationToken.deleteMany({
        where: { identifier, token },
      });
      return {
        success: false,
        error: "We couldn't send your code. Please try again.",
      };
    }

    return { success: true };
  } catch (error) {
    console.error("Wishlist gift claim email failed:", error);
    return {
      success: false,
      error: "We couldn't send your code. Please try again.",
    };
  }
}

export async function claimWishlistGifts(
  input: unknown,
): Promise<WishlistGiftClaimResult> {
  const session = await getSessionUser();
  if (!session) return { success: false, error: "Sign in to claim gifts." };

  const { limited } = checkRateLimit(
    {},
    {
      namespace: "wishlist-gift-claim-verify",
      identifier: session.id,
      limit: 10,
      windowMs: CLAIM_LIFETIME_MS,
    },
  );
  if (limited)
    return {
      success: false,
      error: "Too many attempts. Please try again later.",
    };

  const parsed = wishlistGiftClaimSchema.safeParse(input);
  if (!parsed.success)
    return { success: false, error: parsed.error.issues[0].message };

  try {
    return await prisma.$transaction(
      async (tx): Promise<WishlistGiftClaimResult> => {
        // Read the current database email, never a client argument or cached JWT email.
        const user = await tx.user.findUnique({
          where: { id: session.id },
          select: { email: true, isBlocked: true },
        });
        if (!user?.email || user.isBlocked) {
          return {
            success: false,
            error: "An active account with an email address is required.",
          };
        }

        const email = user.email.trim();
        const identifier = claimIdentifier(session.id, email);
        const consumed = await tx.verificationToken.deleteMany({
          where: {
            identifier,
            token: hashCode(parsed.data.code),
            expires: { gt: new Date() },
          },
        });
        if (consumed.count !== 1)
          return { success: false, error: INVALID_CODE };

        // Exact case-insensitive equality is intentional: ILIKE can interpret
        // valid email characters such as "_" and "%" as wildcard patterns.
        // The token consumption and attribution commit or roll back together.
        const count = await tx.$executeRaw(Prisma.sql`
        UPDATE wishlist_contributions
        SET user_id = ${session.id}::uuid
        WHERE user_id IS NULL
          AND status = 'completed'
          AND LOWER(email) = LOWER(${email})
      `);

        return { success: true, count };
      },
      { isolationLevel: "Serializable" },
    );
  } catch (error) {
    console.error("Wishlist gift claim failed:", error);
    return {
      success: false,
      error: "We couldn't claim your gifts. Please try again.",
    };
  }
}
