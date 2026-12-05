import "server-only";
import { prisma } from "@/lib/prisma";
import type { AdminLogAction } from "@/types/admin-log-types";

// `adminId` must come from the caller's session, never from client input.
export async function logAdminActivity(
  action: AdminLogAction,
  adminId: string,
) {
  try {
    await prisma.logs.create({
      data: { action, admin_id: adminId, created_at: new Date() },
    });
  } catch (error) {
    console.error("Error logging admin activity:", error);
  }
}
