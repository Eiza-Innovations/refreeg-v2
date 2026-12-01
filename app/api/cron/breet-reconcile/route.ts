import { NextRequest, NextResponse } from "next/server";
import { assertCronAuthorized } from "@/lib/api/cron-auth";
import { prisma } from "@/lib/prisma";
import { retryBreetEvents } from "@/lib/payments/breet-inbox";
import {
  processBreetTrade,
  breetEnvironment,
  listCompletedBreetTrades,
} from "@/lib/payments/breet-processing";

export const dynamic = "force-dynamic";

async function runReconcile(maxPages = 3, startPage = 1) {
  const environment = breetEnvironment();
  const report = {
    pagesFetched: 0,
    scanned: 0,
    verified: 0,
    alreadyRecorded: 0,
    deferred: 0,
    errors: [] as string[],
  };
  // Bound new lookups per invocation to avoid hammering the provider API.
  let attempts = 0;
  for (
    let page = startPage;
    page < startPage + Math.min(10, Math.max(1, Math.floor(maxPages)));
    page++
  ) {
    const ids = await listCompletedBreetTrades(page);
    report.pagesFetched++;
    if (!ids.length) break;
    const recorded = await prisma.breetDeposit.findMany({
      where: {
        environment,
        tradeId: { in: ids },
        status: "completed",
        donationId: { not: null },
      },
      select: { tradeId: true },
    });
    const known = new Set(recorded.map((row) => row.tradeId));
    for (const id of ids) {
      report.scanned++;
      if (known.has(id)) {
        report.alreadyRecorded++;
        continue;
      }
      if (attempts >= 20) {
        report.deferred++;
        continue;
      }
      attempts++;
      try {
        await processBreetTrade(id);
        report.verified++;
      } catch (error) {
        report.errors.push(
          `Trade ${id}: ${error instanceof Error ? error.message.split("\n")[0].slice(0, 180) : "verification failed"}`,
        );
      }
    }
  }
  return report;
}

export async function POST(request: NextRequest) {
  const denied = assertCronAuthorized(request);
  if (denied) return denied;

  let environment: string | undefined;
  const startedAt = new Date();
  try {
    environment = breetEnvironment();
    await prisma.breetReconcileRun.upsert({
      where: { environment },
      create: { environment, startedAt, status: "running" },
      update: { startedAt, finishedAt: null, status: "running", errorCount: 0 },
    });
    const pagesParam = Number(
      new URL(request.url).searchParams.get("pages") || "0",
    );
    const maxPages =
      Number.isFinite(pagesParam) && pagesParam > 0 ? pagesParam : undefined;

    const start = Number(
      new URL(request.url).searchParams.get("startPage") || "1",
    );
    const startPage = Number.isSafeInteger(start) && start > 0 ? start : 1;
    const inbox = await retryBreetEvents();
    const report = { ...(await runReconcile(maxPages, startPage)), inbox };
    console.log("breet-reconcile report:", JSON.stringify(report));
    if (report.errors.length > 0) {
      console.error("breet-reconcile errors:", report.errors);
    }
    const errorCount = report.errors.length + inbox.attempted - inbox.processed;
    await prisma.breetReconcileRun.updateMany({
      where: { environment, startedAt },
      data: {
        finishedAt: new Date(),
        status: errorCount || report.deferred ? "degraded" : "success",
        errorCount,
      },
    });
    return NextResponse.json(report);
  } catch (e) {
    if (environment)
      await prisma.breetReconcileRun
        .updateMany({
          where: { environment, startedAt },
          data: { finishedAt: new Date(), status: "failed", errorCount: 1 },
        })
        .catch(() => undefined);
    console.error("breet-reconcile cron error:", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Internal error" },
      { status: 500 },
    );
  }
}

/** Vercel cron and most schedulers use GET; treat like POST. */
export async function GET(request: NextRequest) {
  return POST(request);
}
