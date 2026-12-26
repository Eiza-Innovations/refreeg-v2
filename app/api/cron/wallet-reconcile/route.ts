import { NextRequest, NextResponse } from "next/server";
import { assertCronAuthorized } from "@/lib/api/cron-auth";
import { isMoneyWalletEnabled } from "@/lib/money-wallet/config";
import { runWalletReconciliation } from "@/lib/money-wallet/reconcile-job";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const denied = assertCronAuthorized(req);
  if (denied) return denied;
  if (!isMoneyWalletEnabled) {
    return NextResponse.json({ success: true, skipped: true });
  }

  const result = await runWalletReconciliation();
  return NextResponse.json({ success: true, ...result });
}
