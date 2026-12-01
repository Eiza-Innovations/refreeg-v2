"use server";

import { revalidatePath } from "next/cache";
import { logAdminActivity } from "@/actions/admin/database-actions";
import { getUserRole } from "@/lib/auth/admin-auth";
import { executeUserAccountDeletion } from "@/lib/auth/account-deletion";
import { auth } from "@/lib/auth/auth";
import { isStoreReviewDemoAccount } from "@/lib/auth/store-review-demo";
import { prisma } from "@/lib/prisma";
import type { AdminActionResult } from "@/types/role-types";

export async function blockUser(userId: string): Promise<AdminActionResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: "Sign in again to block users." };
  }
  if (session.user.id === userId) {
    return { success: false, error: "You can't block your own account." };
  }

  const currentUserRole = await getUserRole(session.user.id);
  if (currentUserRole !== "admin" && currentUserRole !== "manager") {
    return {
      success: false,
      error: "Only admins and managers can block users.",
    };
  }

  const targetUserRole = await getUserRole(userId);
  if (currentUserRole === "manager" && targetUserRole === "admin") {
    return { success: false, error: "Managers can't block admin accounts." };
  }

  try {
    const now = new Date();
    await prisma.user.update({
      where: { id: userId },
      data: {
        isBlocked: true,
        sessions_invalidated_after: now,
        updatedAt: now,
      },
    });
    await logAdminActivity("block-user", session.user.id);
  } catch (error) {
    console.error("Error blocking user:", error);
    return { success: false, error: "Couldn't block this user. Try again." };
  }

  revalidatePath("/dashboard/admin/users");
  return { success: true, error: null };
}

export async function unblockUser(userId: string): Promise<AdminActionResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: "Sign in again to unblock users." };
  }

  const currentUserRole = await getUserRole(session.user.id);
  if (currentUserRole !== "admin" && currentUserRole !== "manager") {
    return {
      success: false,
      error: "Only admins and managers can unblock users.",
    };
  }

  try {
    await prisma.user.update({
      where: { id: userId },
      data: { isBlocked: false, updatedAt: new Date() },
    });
    await logAdminActivity("unblock-user", session.user.id);
  } catch (error) {
    console.error("Error unblocking user:", error);
    return { success: false, error: "Couldn't unblock this user. Try again." };
  }

  revalidatePath("/dashboard/admin/users");
  return { success: true, error: null };
}

export async function isUserBlocked(userId: string): Promise<boolean> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { isBlocked: true },
    });
    return user?.isBlocked || false;
  } catch (error) {
    console.error("Error checking if user is blocked:", error);
    return false;
  }
}

export async function deleteUserAccount(
  userId: string,
): Promise<{ error: string | null }> {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return { error: "Sign in again to delete your account." };
    }

    if (session.user.id !== userId) {
      return { error: "You can only delete your own account" };
    }

    if (isStoreReviewDemoAccount(session.user.email)) {
      revalidatePath("/dashboard/settings");
      return { error: null };
    }

    const result = await executeUserAccountDeletion(userId);
    if (!result.success) {
      return {
        error: result.error ?? "Couldn't delete your account. Try again.",
      };
    }

    revalidatePath("/dashboard/settings");
    return { error: null };
  } catch (error) {
    console.error("Error in deleteUserAccount:", error);
    return { error: "Couldn't delete your account. Try again." };
  }
}

export async function deleteUserAsAdmin(
  userId: string,
): Promise<AdminActionResult> {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return { success: false, error: "Sign in again to delete users." };
    }

    if (session.user.id === userId) {
      return {
        success: false,
        error: "You can't delete your own account from user management.",
      };
    }

    const currentUserRole = await getUserRole(session.user.id);
    if (currentUserRole !== "admin" && currentUserRole !== "manager") {
      return {
        success: false,
        error: "Only admins and managers can delete users.",
      };
    }

    const targetUserRole = await getUserRole(userId);
    if (currentUserRole === "manager" && targetUserRole === "admin") {
      return {
        success: false,
        error: "Managers can't delete admin accounts.",
      };
    }

    const result = await executeUserAccountDeletion(userId);
    if (!result.success) {
      return {
        success: false,
        error: result.error ?? "Couldn't delete this user. Try again.",
      };
    }

    await logAdminActivity("delete-user", session.user.id);

    revalidatePath("/dashboard/admin/users");
    return { success: true, error: null };
  } catch (error) {
    console.error("Error in deleteUserAsAdmin:", error);
    return { success: false, error: "Couldn't delete this user. Try again." };
  }
}
