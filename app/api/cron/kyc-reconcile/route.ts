import { NextRequest, NextResponse } from "next/server";
import { assertCronAuthorized } from "@/lib/api/cron-auth";
import { prisma } from "@/lib/prisma";
import { syncDiditSessionForRow } from "@/lib/didit-processing";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const denied = assertCronAuthorized(request);
  if (denied) return denied;

  try {
    const rows = await prisma.kyc_verifications.findMany({
      where: {
        document_type: "didit",
        status: { in: ["pending", "in_progress", "resubmitted"] },
      },
      orderBy: [{ updated_at: "asc" }, { id: "asc" }],
      take: 8,
      select: {
        id: true,
        user_id: true,
        status: true,
        document_url: true,
        admin_notified_at: true,
      },
    });
    const results = await Promise.allSettled(rows.map(syncDiditSessionForRow));
    const failed = results.filter((result) => result.status === "rejected");
    for (const result of failed)
      console.error("[KYC Reconcile] Sync failed:", result.reason);
    // Rotate unchanged sessions too, so older open attempts cannot starve others.
    if (rows.length) {
      await prisma.kyc_verifications.updateMany({
        where: { id: { in: rows.map((row) => row.id) } },
        data: { updated_at: new Date() },
      });
    }
    return NextResponse.json({ attempted: rows.length, failed: failed.length });
  } catch (error) {
    console.error("[KYC Reconcile] Failed:", error);
    return NextResponse.json(
      { error: "KYC reconciliation failed" },
      { status: 500 },
    );
  }
}

export async function GET(request: NextRequest) {
  return POST(request);
}
