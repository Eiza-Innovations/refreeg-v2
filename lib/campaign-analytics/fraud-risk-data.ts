import { prisma } from "@/lib/prisma";
import { donorStats } from "@/lib/campaign-analytics/fraud-risk-donors";
import { DAY_MS, reportingWindow } from "@/lib/campaign-analytics/period";
import { ownerSelect } from "@/lib/campaign-analytics/shared";
import {
  AUDIT_CLEARED,
  AUDIT_TAKEN_DOWN,
} from "@/lib/campaign-analytics/risk-levels";

const CLEARED_QUIET_DAYS = 30;
const LOOKBACK_DAYS = 90;
const STORY_WINDOW_DAYS = 365;

/** Every row the risk score reads. */
export async function loadRiskInputs() {
  const now = Date.now();
  const causes = await prisma.cause.findMany({
    where: {
      status: "approved",
      deleted_at: null,
      OR: [
        { end_date: null },
        { end_date: { gte: new Date(now - LOOKBACK_DAYS * DAY_MS) } },
      ],
    },
    select: {
      id: true,
      title: true,
      description: true,
      goal: true,
      raised: true,
      image: true,
      createdAt: true,
      start_date: true,
      compliance_paused: true,
      compliance_paused_at: true,
      userId: true,
      user: {
        select: {
          ...ownerSelect,
          createdAt: true,
          isBlocked: true,
          accountName: true,
        },
      },
    },
  });
  const ids = causes.map((cause) => cause.id);
  const userIds = [...new Set(causes.map((cause) => cause.userId))];
  const images = [
    ...new Set(
      causes.map((c) => c.image).filter((v): v is string => Boolean(v)),
    ),
  ];
  const monthStart = reportingWindow("month").from;
  const storyLookback = new Date(now - STORY_WINDOW_DAYS * DAY_MS);

  const [
    imageMatches,
    recentDescriptions,
    donors,
    approvedKyc,
    rejectedReceipts,
    pastRemovals,
    audits,
    takenDownAudits,
  ] = await Promise.all([
    images.length > 0
      ? prisma.cause.findMany({
          where: { image: { in: images }, id: { notIn: ids } },
          select: { id: true, userId: true, image: true, title: true },
        })
      : [],
    prisma.cause.findMany({
      where: {
        createdAt: { gte: storyLookback },
        description: { not: null },
      },
      select: { id: true, userId: true, title: true, description: true },
    }),
    donorStats(ids),
    userIds.length > 0
      ? prisma.kyc_verifications.findMany({
          where: { user_id: { in: userIds }, status: "approved" },
          select: { user_id: true },
        })
      : [],
    ids.length > 0
      ? prisma.campaign_proof_updates.groupBy({
          by: ["cause_id"],
          where: { cause_id: { in: ids }, status: "rejected" },
          _count: { _all: true },
        })
      : [],
    userIds.length > 0
      ? prisma.cause.groupBy({
          by: ["userId"],
          where: { userId: { in: userIds }, status: "removed" },
          _count: { _all: true },
        })
      : [],
    ids.length > 0
      ? prisma.admin_audit_entries.findMany({
          where: {
            kind: "cause",
            target_id: { in: ids },
            action: AUDIT_CLEARED,
            created_at: { gte: new Date(now - CLEARED_QUIET_DAYS * DAY_MS) },
          },
          select: { target_id: true },
        })
      : [],
    prisma.admin_audit_entries.findMany({
      where: { action: AUDIT_TAKEN_DOWN, created_at: { gte: monthStart } },
      select: { metadata: true },
    }),
  ]);

  return {
    causes,
    imageMatches,
    recentDescriptions,
    donors,
    approvedKyc,
    rejectedReceipts,
    pastRemovals,
    audits,
    takenDownAudits,
  };
}
