import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { generateOtpCode, hashOtpCode, otpMatches } from "@/lib/auth/otp";

const CODE_TTL_MS = 10 * 60_000;
const RESEND_AFTER_MS = 60_000;
const MAX_ATTEMPTS = 5;

/** Stores a fresh code for the admin and returns it to email, or an error. */
export async function issueAdminActionCode(
  userId: string,
): Promise<{ code: string } | { error: string }> {
  // Locked per admin so two calls can't both pass the resend check.
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw(
      Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${userId}))`,
    );
    const latest = await tx.adminActionCode.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });
    if (latest && Date.now() - latest.createdAt.getTime() < RESEND_AFTER_MS) {
      return {
        error: "A code was just sent. Wait a minute before asking again.",
      };
    }

    const code = generateOtpCode();
    await tx.adminActionCode.create({
      data: {
        userId,
        codeHash: hashOtpCode(code),
        expiresAt: new Date(Date.now() + CODE_TTL_MS),
      },
    });
    return { code };
  });
}

/** Checks the admin's latest unused code and spends it. Returns an error or null. */
export async function consumeAdminActionCode(
  userId: string,
  code: string,
): Promise<string | null> {
  const latest = await prisma.adminActionCode.findFirst({
    where: { userId, usedAt: null },
    orderBy: { createdAt: "desc" },
    select: { id: true, codeHash: true, expiresAt: true },
  });
  if (!latest || latest.expiresAt < new Date()) {
    return "Your code has expired. Send a new one.";
  }
  // The try is claimed before comparing, so parallel guesses can't skip the limit.
  const claimed = await prisma.adminActionCode.updateMany({
    where: { id: latest.id, usedAt: null, attempts: { lt: MAX_ATTEMPTS } },
    data: { attempts: { increment: 1 } },
  });
  if (claimed.count === 0) return "Too many wrong codes. Send a new one.";
  if (!otpMatches(code, latest.codeHash)) return "That code is wrong.";

  // Spending is conditional so one code can't authorise two actions at once.
  const spent = await prisma.adminActionCode.updateMany({
    where: { id: latest.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  return spent.count === 1
    ? null
    : "That code was already used. Send a new one.";
}
