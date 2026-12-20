"use server";

import { Prisma } from "@prisma/client";
import { z } from "zod";
import {
  isAdmin,
  requireAdmin,
  requireAdminOrManager,
} from "@/lib/auth/admin-auth";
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

const ADMINS_ONLY = "Only admins can do this";
const NOT_WAITING = "This request isn't waiting for you";
const CODE_NOT_SENT = "Couldn't send the code. Try again.";

const adminId = () =>
  requireAdmin().then(
    (user) => user.id as string,
    () => null,
  );

export async function getEizaSupply(): Promise<EizaSupplyResult> {
  const viewer = await requireAdminOrManager().catch(() => null);
  const viewerId = viewer?.id;
  if (!viewerId) return { success: false, error: "Unauthorized" };

  try {
    const [totals, changes, admins, canAct] = await Promise.all([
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
          requestedBy: { select: { fullName: true } },
          approver: { select: { fullName: true } },
        },
      }),
      prisma.role.findMany({
        where: { role: "admin", user_id: { not: viewerId } },
        select: { user: { select: { id: true, ...nameSelect } } },
      }),
      isAdmin(viewerId),
    ]);

    return {
      success: true,
      data: {
        overview: {
          ...totals,
          cap: EIZA_SUPPLY_CAP,
          treasury: totals.totalSupply - totals.inCirculation,
        },
        changes,
        // Only someone who can request a change needs the admins' emails.
        approvers: canAct ? admins.map(({ user }) => user) : [],
        viewerId,
        canAct,
      },
    };
  } catch (error) {
    console.error("[EizaSupply] Failed to load supply:", error);
    return { success: false, error: "Couldn't load the EIZA supply" };
  }
}

export async function sendEizaSupplyCode(): Promise<EizaActionResult> {
  const userId = await adminId();
  if (!userId) return { success: false, error: ADMINS_ONLY };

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
      : { success: false, error: CODE_NOT_SENT };
  } catch (error) {
    console.error("[EizaSupply] Failed to send code:", error);
    return { success: false, error: CODE_NOT_SENT };
  }
}

export async function requestEizaSupplyChange(
  input: EizaSupplyRequestInput,
): Promise<EizaActionResult> {
  const userId = await adminId();
  if (!userId) return { success: false, error: ADMINS_ONLY };

  const parsed = eizaSupplyRequestSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0].message };
  }
  const { action, amount, pool, reason, approverId, code } = parsed.data;
  if (approverId === userId) {
    return { success: false, error: "Choose someone else to approve" };
  }

  try {
    if (!(await isAdmin(approverId))) {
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
  const userId = await adminId();
  if (!userId) return { success: false, error: ADMINS_ONLY };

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
      if (!request) return NOT_WAITING;

      const preview = previewSupplyChange(
        await getEizaSupplyTotals(tx),
        request.action,
        request.amount,
      );
      if (preview.error) return preview.error;

      // Rejecting takes no lock, so the write is conditional too.
      const approved = await tx.eizaSupplyRequest.updateMany({
        where: {
          id: parsed.data.requestId,
          status: "pending",
          approverId: userId,
        },
        data: { status: "approved", decidedAt: new Date() },
      });
      return approved.count === 1 ? null : NOT_WAITING;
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
  const userId = await adminId();
  if (!userId) return { success: false, error: ADMINS_ONLY };
  if (!z.string().uuid().safeParse(requestId).success) {
    return { success: false, error: NOT_WAITING };
  }

  try {
    const rejected = await prisma.eizaSupplyRequest.updateMany({
      where: { id: requestId, status: "pending", approverId: userId },
      data: { status: "rejected", decidedAt: new Date() },
    });
    if (rejected.count === 0) {
      return { success: false, error: NOT_WAITING };
    }
    await logAdminActivity("reject-eiza-supply", userId);
    return { success: true };
  } catch (error) {
    console.error("[EizaSupply] Failed to reject change:", error);
    return { success: false, error: "Couldn't reject the request. Try again." };
  }
}
