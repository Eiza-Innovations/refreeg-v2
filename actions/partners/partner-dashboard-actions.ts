"use server";

import {
  getAdminActor,
  getAuthenticatedUser,
} from "@/lib/partners/partner-auth";
import { resolvePartnerForUser } from "@/lib/partners/partner-account";
import {
  toPartnerSummary,
  toRequestItem,
  toTransactionItem,
} from "@/lib/partners/partner-mappers";
import { categoryTokensFor, toNum } from "@/lib/partners/partner-utils";
import { prisma } from "@/lib/prisma";
import type {
  AdminPartnerCreditsDashboardData,
  PartnerActionResult,
  PartnerCreditsDashboardData,
} from "@/types/partner-credit-types";

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export async function getAdminPartnerCreditsDashboard(): Promise<
  PartnerActionResult<AdminPartnerCreditsDashboardData>
> {
  const actor = await getAdminActor();
  if (!actor.ok) return { success: false, error: actor.error };

  const [partnerRows, requestRows] = await Promise.all([
    prisma.partnerAccount.findMany({
      orderBy: { createdAt: "desc" },
    }),
    prisma.partnerCreditRequest.findMany({
      where: { status: "pending_approval" },
      include: {
        partner: { select: { name: true, contactEmail: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const requesterIds = Array.from(
    new Set(requestRows.map((row) => row.requestedById)),
  );
  const requesters =
    requesterIds.length > 0
      ? await prisma.user.findMany({
          where: { id: { in: requesterIds } },
          select: { id: true, fullName: true, email: true },
        })
      : [];
  const requesterMap = new Map(
    requesters.map((u) => [u.id, u.fullName || u.email || "Admin"]),
  );

  const now = Date.now();
  const cutoff = now + THIRTY_DAYS_MS;

  const partners = partnerRows.map(toPartnerSummary);
  const activePartners = partners.filter(
    (p) => p.status !== "pending_approval" && p.status !== "rejected",
  );
  const creditsIssued = activePartners.reduce(
    (sum, p) => sum + p.creditsIssued,
    0,
  );
  const creditsUsed = activePartners.reduce((sum, p) => sum + p.creditsUsed, 0);
  const expiringIn30Days = activePartners.reduce((sum, p) => {
    const expMs = Date.parse(p.expiresAt);
    if (expMs > now && expMs <= cutoff) {
      return sum + p.creditsAvailable;
    }
    return sum;
  }, 0);

  const pendingRequests = requestRows.map((row) =>
    toRequestItem(
      row,
      row.partner,
      requesterMap.get(row.requestedById) || "Admin",
    ),
  );

  return {
    success: true,
    data: {
      kpis: {
        partnerCount: activePartners.length,
        creditsIssued,
        creditsUsed,
        expiringIn30Days,
      },
      partners,
      pendingRequests,
      currentAdminId: actor.userId,
    },
  };
}

export async function getPartnerCreditsDashboard(): Promise<
  PartnerActionResult<PartnerCreditsDashboardData>
> {
  const actor = await getAuthenticatedUser();
  if (!actor.ok) return { success: false, error: actor.error };

  const partner = await resolvePartnerForUser(actor.userId, actor.email);
  if (!partner) {
    return {
      success: true,
      data: {
        partner: null,
        transactions: [],
        pendingTopUpRequests: [],
        eligibleCauses: [],
      },
    };
  }

  const categoryFilter = Array.from(
    categoryTokensFor(partner.eligibleCategories),
  );

  const [transactions, pendingTopUps, causes] = await Promise.all([
    prisma.partnerCreditTransaction.findMany({
      where: { partnerId: partner.id },
      orderBy: { createdAt: "desc" },
    }),
    prisma.partnerCreditRequest.findMany({
      where: {
        partnerId: partner.id,
        kind: "top_up",
        status: "pending_approval",
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.cause.findMany({
      where: {
        status: "approved",
        paused: false,
        compliance_paused: false,
        ...(categoryFilter.length > 0
          ? { category: { in: categoryFilter, mode: "insensitive" } }
          : {}),
      },
      select: {
        id: true,
        title: true,
        category: true,
        goal: true,
        raised: true,
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);

  const allocatedByCause = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.causeId && toNum(tx.amount) < 0) {
      allocatedByCause.set(
        tx.causeId,
        (allocatedByCause.get(tx.causeId) ?? 0) + Math.abs(toNum(tx.amount)),
      );
    }
  }

  return {
    success: true,
    data: {
      partner: toPartnerSummary(partner),
      transactions: transactions.map(toTransactionItem),
      pendingTopUpRequests: pendingTopUps.map((request) =>
        toRequestItem(request, partner, partner.name),
      ),
      eligibleCauses: causes.map((cause) => ({
        id: cause.id,
        title: cause.title,
        category: cause.category,
        goal: toNum(cause.goal),
        raised: toNum(cause.raised),
        allocatedByPartner: allocatedByCause.get(cause.id) ?? 0,
      })),
    },
  };
}
