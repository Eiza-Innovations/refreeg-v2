"use server";

import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth/auth";
import { getUserRole, isAdminOrManager } from "@/lib/auth/admin-auth";
import { listUsersWithRoles } from "./role-actions";
import { revalidatePath } from "next/cache";
import type { UserWithRole } from "@/types";

export async function blockUser(userId: string): Promise<boolean> {
  const session = await auth();

  if (!session?.user?.id) {
    console.error("Unauthorized: No user found");
    return false;
  }

  const hasPermission = await isAdminOrManager(session.user.id);
  if (!hasPermission) {
    console.error("Unauthorized: User is not admin or manager");
    return false;
  }

  await prisma.user.update({
    where: { id: userId },
    data: {
      isBlocked: true,
      updatedAt: new Date(),
    },
  });

  await prisma.logs.create({
    data: {
      action: "block-user",
      admin_id: session.user.id,
      created_at: new Date(),
    },
  });

  revalidatePath("/dashboard/admin/users");
  return true;
}

export async function unblockUser(userId: string): Promise<boolean> {
  const session = await auth();

  if (!session?.user?.id) {
    console.error("Unauthorized: No user found");
    return false;
  }

  const hasPermission = await isAdminOrManager(session.user.id);
  if (!hasPermission) {
    console.error("Unauthorized: User is not admin or manager");
    return false;
  }

  await prisma.user.update({
    where: { id: userId },
    data: {
      isBlocked: false,
      updatedAt: new Date(),
    },
  });

  await prisma.logs.create({
    data: {
      action: "unblock-user",
      admin_id: session.user.id,
      created_at: new Date(),
    },
  });

  revalidatePath("/dashboard/admin/users");
  return true;
}

export async function isUserBlocked(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isBlocked: true },
  });

  return user?.isBlocked || false;
}

export async function deleteUserAsAdmin(
  userId: string,
): Promise<{ error: string | null }> {
  const session = await auth();

  if (!session?.user?.id) {
    return { error: "Not authenticated" };
  }

  const userRole = await getUserRole(session.user.id);
  if (userRole !== "admin" && userRole !== "manager") {
    return { error: "Unauthorized: Only admins and managers can delete users" };
  }

  try {
    const moneyWallet = await prisma.moneyWallet.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (moneyWallet) {
      return {
        error: "This user has wallet money records and cannot be deleted",
      };
    }

    await prisma.kyc_verifications.deleteMany({
      where: { user_id: userId },
    });

    await prisma.role.deleteMany({
      where: { user_id: userId },
    });

    await prisma.userWallet.deleteMany({
      where: { userId },
    });

    await prisma.userStreak.deleteMany({
      where: { userId },
    });

    await prisma.rewardTransaction.deleteMany({
      where: { userId },
    });

    await prisma.session.deleteMany({
      where: { userId },
    });
    await prisma.account.deleteMany({
      where: { userId },
    });

    await prisma.user.delete({
      where: { id: userId },
    });

    await prisma.logs.create({
      data: {
        action: "delete-user",
        admin_id: session.user.id,
        created_at: new Date(),
      },
    });

    revalidatePath("/dashboard/admin/users");
    return { error: null };
  } catch (error) {
    console.error("Error in deleteUserAsAdmin:", error);
    return {
      error: error instanceof Error ? error.message : "Failed to delete user",
    };
  }
}

export async function getUserDetailsForAdmin(userId: string) {
  const session = await auth();

  if (!session?.user?.id) {
    throw new Error("Unauthorized");
  }

  const hasPermission = await isAdminOrManager(session.user.id);
  if (!hasPermission) {
    throw new Error("Unauthorized: Admin or Manager role required");
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      username: true,
      phone: true,
      profilePhoto: true,
      isBlocked: true,
      isVerified: true,
      createdAt: true,
      total_points: true,
      current_tier: true,
      roles: {
        select: { role: true },
      },

      causes: {
        take: 5,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          title: true,
          status: true,
          raised: true,
          goal: true,
          createdAt: true,
        },
      },
      donations: {
        take: 5,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          amount: true,
          status: true,
          createdAt: true,
          cause: {
            select: { title: true },
          },
        },
      },
    },
  });

  if (!user) return null;

  const kyc = await prisma.kyc_verifications.findFirst({
    where: { user_id: userId },
    orderBy: { created_at: "desc" },
    select: {
      id: true,
      status: true,
      document_type: true,
      created_at: true,
    },
  });

  return {
    ...user,
    kyc_verifications: kyc ? [kyc] : [],
  };
}

export async function exportUsersToCSV(): Promise<{
  csv: string;
  error: string | null;
}> {
  try {
    const users = await listUsersWithRoles();
    const activeUsers = users.filter((user) => !user.is_blocked);

    const headers = [
      "ID",
      "Full Name",
      "Email",
      "Role",
      "KYC Status",
      "Joined Date",
    ];

    const rows = activeUsers.map((user: UserWithRole) => {
      return [
        user.id,
        user.full_name || "N/A",
        user.email,
        user.role,
        user.kyc_status || "Not Submitted",
        new Date(user.created_at).toLocaleDateString(),
      ].map((field) => {
        const stringField = String(field);
        if (stringField.includes(",") || stringField.includes('"')) {
          return `"${stringField.replace(/"/g, '""')}"`;
        }
        return stringField;
      });
    });

    const csvContent = [
      headers.join(","),
      ...rows.map((row) => row.join(",")),
    ].join("\n");

    return { csv: csvContent, error: null };
  } catch (error) {
    console.error("Error exporting users to CSV:", error);
    return {
      csv: "",
      error: "Couldn't export users. Try again.",
    };
  }
}
