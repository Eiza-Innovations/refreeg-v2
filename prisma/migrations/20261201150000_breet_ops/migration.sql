CREATE TABLE "breet_reconcile_runs" (
  "environment" TEXT NOT NULL,
  "startedAt" TIMESTAMPTZ(6) NOT NULL,
  "finishedAt" TIMESTAMPTZ(6),
  "status" TEXT NOT NULL,
  "errorCount" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "breet_reconcile_runs_pkey" PRIMARY KEY ("environment")
);
