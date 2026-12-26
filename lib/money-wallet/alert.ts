import "server-only";
import * as Sentry from "@sentry/nextjs";
import { reportToRefreegAlert } from "@/lib/refreeg-alert-reporter";

/** Something about creator money needs a person to look. */
export async function alertWallet(message: string) {
  console.error(`[Wallet alert] ${message}`);
  Sentry.captureMessage(`[Wallet] ${message}`, "error");
  await reportToRefreegAlert({
    source: "server",
    name: "WalletAlert",
    message,
    severity: "CRITICAL",
  });
}
