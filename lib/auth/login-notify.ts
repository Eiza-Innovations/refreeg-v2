import { createHash, timingSafeEqual } from "crypto";
import { prisma } from "@/lib/prisma";
import { sendLoginNotificationEmail } from "@/services/mail";

export interface LoginNotificationInput {
  email: string;
  userName: string;
  loginTime?: string;
  device?: string;
  userAgent?: string | null;
}

function sha256Digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/**
 * Verifies the shared internal caller secret (`AUTH_SECRET`) using
 * constant-time SHA-256 digest comparison so secret length cannot leak.
 */
export function hasValidInternalSecret(provided: string | null): boolean {
  const secret = process.env.AUTH_SECRET;
  if (!secret || !provided) return false;

  return timingSafeEqual(sha256Digest(provided), sha256Digest(secret));
}

/**
 * Looks up the account first and sends a login alert only when the account exists
 * and its stored user agent changed, preventing unauthenticated email relay and
 * account-existence oracles.
 */
export async function notifyNewDeviceLogin(
  input: LoginNotificationInput,
): Promise<{ success: true }> {
  const email = input.email.trim().toLowerCase();
  const { userName, loginTime, device, userAgent } = input;

  if (
    process.env.REFREEG_E2E_EMAIL &&
    email === process.env.REFREEG_E2E_EMAIL.trim().toLowerCase()
  ) {
    return { success: true };
  }

  const profile = await prisma.user.findUnique({
    where: { email },
    select: { lastLoginUserAgent: true },
  });

  if (!profile) {
    return { success: true };
  }

  const normalizedUserAgent = userAgent ?? null;
  if (profile.lastLoginUserAgent === normalizedUserAgent) {
    return { success: true };
  }

  await sendLoginNotificationEmail({
    email,
    userName,
    loginTime: loginTime ?? new Date().toLocaleString(),
    device: device ?? "Unknown Device",
  });

  await prisma.user.update({
    where: { email },
    data: { lastLoginUserAgent: normalizedUserAgent },
  });

  return { success: true };
}
