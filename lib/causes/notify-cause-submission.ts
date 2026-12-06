import { prisma } from "@/lib/prisma";
import { sendCauseSubmissionAdminNotification } from "@/services/mail";

/** Emails the admins that a campaign or edit awaits review. Never throws. */
export async function notifyAdminsOfCauseSubmission(
  userId: string,
  title: string,
  reviewPath: string,
) {
  try {
    const profile = await prisma.user.findUnique({
      where: { id: userId },
      select: { fullName: true, email: true },
    });
    if (!profile?.email) return;

    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL || "https://www.refreeg.com";
    sendCauseSubmissionAdminNotification(
      profile.fullName || "User",
      profile.email,
      title,
      `${baseUrl}${reviewPath}`,
    ).catch((err) => console.error("Background notification error:", err));
  } catch (error) {
    console.error("Error sending cause admin notification:", error);
  }
}
