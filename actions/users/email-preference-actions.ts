"use server";

import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth/session-user";

/** Whether the signed-in user gets admin announcements. */
export async function getMarketingEmails() {
  const user = await getSessionUser();
  if (!user) return { success: false as const, error: "Not signed in" };
  const row = await prisma.user.findUnique({
    where: { id: user.id },
    select: { marketing_emails: true },
  });
  if (!row) return { success: false as const, error: "Account not found" };
  return { success: true as const, data: { enabled: row.marketing_emails } };
}

export async function setMarketingEmails(enabled: boolean) {
  const user = await getSessionUser();
  if (!user) return { success: false, error: "Not signed in" };
  if (typeof enabled !== "boolean") {
    return { success: false, error: "Choose on or off" };
  }
  try {
    await prisma.user.update({
      where: { id: user.id },
      data: {
        marketing_emails: enabled,
        marketing_emails_updated_at: new Date(),
      },
    });
    return { success: true };
  } catch (error) {
    console.error("[setMarketingEmails] Update failed:", error);
    return { success: false, error: "Could not save your email preference" };
  }
}
