"use server";

import { Prisma } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/lib/auth/auth";
import { getUserRole } from "@/lib/auth/admin-auth";
import {
  consumeAdminActionCode,
  issueAdminActionCode,
} from "@/lib/auth/admin-action-code";
import { logAdminActivity } from "@/lib/admin/activity-log";
import { prisma } from "@/lib/prisma";
import { getEizaSupplyTotals } from "@/lib/rewards/eiza-supply";
import {
  EIZA_SUPPLY_CAP,
  formatCoins as coins,
  previewSupplyChange,
} from "@/lib/rewards/eiza-supply-math";
import {
  eizaSupplyApproveSchema,
  eizaSupplyRequestSchema,
  type EizaSupplyApproveInput,
  type EizaSupplyRequestInput,
} from "@/lib/schemas/eiza-supply.schema";
import { deriveShortDisplayName } from "@/lib/users/display-name";
import {
  sendAdminActionCodeEmail,
  sendEizaSupplyRequestedEmail,
} from "@/services/mail";
import type {
  EizaActionResult,
  EizaSupplyResult,
} from "@/types/eiza-supply-types";

const CHANGES_SHOWN = 100;
// Serialises approvals so two can't both pass the cap or treasury check.
const SUPPLY_LOCK_KEY = 7_340_211;

const nameSelect = { fullName: true, email: true } as const;
const shortName = (user: { fullName: string | null }) =>
  deriveShortDisplayName(user.fullName, "Admin");

async function sessionRole() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return null;
  return { userId, role: await getUserRole(userId) };
}

async function requireSuperAdmin() {
  const viewer = await sessionRole();
  return viewer?.role === "admin" ? viewer.userId : null;
}

export async function getEizaSupply(): Promise<EizaSupplyResult> {
  const viewer = await sessionRole();
  if (!viewer || viewer.role === "user") {
    return { success: false, error: "Unauthorized" };
  }

  try {
    const [totals, rows, admins] = await Promise.all([
      getEizaSupplyTotals(),
      prisma.eizaSupplyRequest.findMany({
        orderBy: { createdAt: "desc" },
        take: CHANGES_SHOWN,
        select: {
          id: true,
          action: true,
          amount: true,
          reason: true,
          status: true,
          approverId: true,
          createdAt: true,
          requestedBy: { select: nameSelect },
          approver: { select: nameSelect },
        },
      }),
      prisma.role.findMany({
        where: { role: "admin", user_id: { not: viewer.userId } },
        select: { user: { select: { id: true, ...nameSelect } } },
      }),
    ]);

    return {
      success: true,
      data: {
        overview: {
          ...totals,
          cap: EIZA_SUPPLY_CAP,
          treasury: totals.totalSupply - totals.inCirculation,
        },
        changes: rows.map((row) => ({
          id: row.id,
          action: row.action,
          amount: row.amount,
          reason: row.reason,
          status: row.status,
          requestedBy: shortName(row.requestedBy),
          approver: shortName(row.approver),
          approverId: row.approverId,
          createdAt: row.createdAt.toISOString(),
        })),
        approvers: admins.map(({ user }) => ({
          id: user.id,
          name: user.fullName || user.email || "Admin",
        })),
        viewerId: viewer.userId,
        canAct: viewer.role === "admin",
      },
    };
  } catch (error) {
    console.error("[EizaSupply] Failed to load supply:", error);
    return { success: false, error: "Couldn't load the EIZA supply" };
  }
}

export async function sendEizaSupplyCode(): Promise<EizaActionResult> {
  const userId = await requireSuperAdmin();
  if (!userId) return { success: false, error: "Only admins can do this" };

  try {
    const issued = await issueAdminActionCode(userId);
    if ("error" in issued) return { success: false, error: issued.error };

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: nameSelect,
    });
    if (!user?.email)
      return { success: false, error: "Your account has no email" };

    const sent = await sendAdminActionCodeEmail({
      email: user.email,
      userName: shortName(user),
      code: issued.code,
    });
    return sent.success
      ? { success: true }
      : { success: false, error: "Couldn't send the code. Try again." };
  } catch (error) {
    console.error("[EizaSupply] Failed to send code:", error);
    return { success: false, error: "Couldn't send the code. Try again." };
  }
}

export async function requestEizaSupplyChange(
  input: EizaSupplyRequestInput,
): Promise<EizaActionResult> {
  const userId = await requireSuperAdmin();
  if (!userId) return { success: false, error: "Only admins can do this" };

  const parsed = eizaSupplyRequestSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0].message };
  }
  const { action, amount, pool, reason, approverId, code } = parsed.data;
  if (approverId === userId) {
    return { success: false, error: "Choose someone else to approve" };
  }

  try {
    if ((await getUserRole(approverId)) !== "admin") {
      return { success: false, error: "The second approver must be an admin" };
    }
    const preview = previewSupplyChange(
      await getEizaSupplyTotals(),
      action,
      amount,
    );
    if (preview.error) return { success: false, error: preview.error };

    const codeError = await consumeAdminActionCode(userId, code);
    if (codeError) return { success: false, error: codeError };

    const created = await prisma.eizaSupplyRequest.create({
      data: { action, amount, pool, reason, requestedById: userId, approverId },
      select: {
        requestedBy: { select: nameSelect },
        approver: { select: nameSelect },
      },
    });
    await logAdminActivity("request-eiza-supply", userId);

    if (created.approver.email) {
      await sendEizaSupplyRequestedEmail({
        email: created.approver.email,
        userName: shortName(created.approver),
        requesterName: created.requestedBy.fullName || "An admin",
        action,
        amount: coins(amount),
        reason,
        totalAfter: coins(preview.totalAfter),
      });
    }
    return { success: true };
  } catch (error) {
    console.error("[EizaSupply] Failed to request change:", error);
    return { success: false, error: "Couldn't save the request. Try again." };
  }
}

export async function approveEizaSupplyChange(
  input: EizaSupplyApproveInput,
): Promise<EizaActionResult> {
  const userId = await requireSuperAdmin();
  if (!userId) return { success: false, error: "Only admins can do this" };

  const parsed = eizaSupplyApproveSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0].message };
  }

  try {
    const codeError = await consumeAdminActionCode(userId, parsed.data.code);
    if (codeError) return { success: false, error: codeError };

    const error = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw(
        Prisma.sql`SELECT pg_advisory_xact_lock(${SUPPLY_LOCK_KEY}::bigint)`,
      );
      const request = await tx.eizaSupplyRequest.findFirst({
        where: {
          id: parsed.data.requestId,
          status: "pending",
          approverId: userId,
          requestedById: { not: userId },
        },
        select: { action: true, amount: true },
      });
      if (!request) return "This request isn't waiting for you";

      const preview = previewSupplyChange(
        await getEizaSupplyTotals(tx),
        request.action,
        request.amount,
      );
      if (preview.error) return preview.error;

      await tx.eizaSupplyRequest.update({
        where: { id: parsed.data.requestId },
        data: { status: "approved", decidedAt: new Date() },
      });
      return null;
    });
    if (error) return { success: false, error };

    await logAdminActivity("approve-eiza-supply", userId);
    return { success: true };
  } catch (error) {
    console.error("[EizaSupply] Failed to approve change:", error);
    return {
      success: false,
      error: "Couldn't approve the request. Try again.",
    };
  }
}

export async function rejectEizaSupplyChange(
  requestId: string,
): Promise<EizaActionResult> {
  const userId = await requireSuperAdmin();
  if (!userId) return { success: false, error: "Only admins can do this" };
  if (!z.string().uuid().safeParse(requestId).success) {
    return { success: false, error: "This request isn't waiting for you" };
  }

  try {
    const rejected = await prisma.eizaSupplyRequest.updateMany({
      where: { id: requestId, status: "pending", approverId: userId },
      data: { status: "rejected", decidedAt: new Date() },
    });
    if (rejected.count === 0) {
      return { success: false, error: "This request isn't waiting for you" };
    }
    await logAdminActivity("reject-eiza-supply", userId);
    return { success: true };
  } catch (error) {
    console.error("[EizaSupply] Failed to reject change:", error);
    return { success: false, error: "Couldn't reject the request. Try again." };
  }
}
