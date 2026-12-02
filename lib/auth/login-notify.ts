import { prisma } from "@/lib/prisma";
import { sendLoginNotificationEmail } from "@/services/mail";
import type { LoginNotificationInput } from "@/types/auth-types";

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
