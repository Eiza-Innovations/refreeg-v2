import Link from "next/link";
import type { adminBreetReport } from "@/lib/payments/breet-report";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type Report = Pick<
  Awaited<ReturnType<typeof adminBreetReport>>,
  "rows" | "count" | "page" | "pageSize" | "environment"
>;
export function BreetReportTable({
  report,
  path,
}: {
  report: Report;
  path: string;
}) {
  const display = (value: string | null, unit = "") =>
    value === null ? "Not reported" : `${unit}${value}`;
  return (
    <section className="space-y-4 rounded-2xl border border-hairline bg-surface p-4 sm:p-6">
      <p className="text-sm text-ink/70">
        {report.count} recorded deposits · {report.environment}. Gross
        conversion is calculated from the reported USD value and rate. Payouts
        are shown only for verified completed withdrawals. Historical deposits
        without a payment intent may be missing from organizer reports.
      </p>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              {[
                "Reference / campaign",
                "USDT",
                "Gross NGN",
                "Breet fee USD",
                "Resolution fee USD",
                "Markup %",
                "Deposit",
                "Settlement",
                "Payout NGN",
                "Withdrawal fee NGN",
              ].map((label) => (
                <TableHead key={label}>{label}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {report.rows.map((row) => (
              <TableRow key={row.reference}>
                <TableCell>
                  <span className="block font-medium">{row.campaign}</span>
                  <span className="text-xs text-ink/60">{row.reference}</span>
                </TableCell>
                <TableCell>{row.received}</TableCell>
                <TableCell>{row.gross}</TableCell>
                <TableCell>{display(row.feeUsd)}</TableCell>
                <TableCell>{display(row.flagFeeUsd)}</TableCell>
                <TableCell>{display(row.markupPercent)}</TableCell>
                <TableCell>{row.depositStatus}</TableCell>
                <TableCell
                  className={
                    row.settlementStatus === "settled"
                      ? "text-forest"
                      : ["failed", "review_required"].includes(
                            row.settlementStatus,
                          )
                        ? "text-rust"
                        : "text-ink"
                  }
                >
                  {row.settlementStatus.replace(/_/g, " ")}
                </TableCell>
                <TableCell>{display(row.payout)}</TableCell>
                <TableCell>{display(row.payoutFee)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {!report.rows.length && (
        <p className="text-sm text-ink/60">
          No recorded cryptocurrency deposits on this page.
        </p>
      )}
      <nav
        aria-label="Report pages"
        className="flex gap-4 text-sm text-blue-accent"
      >
        {report.page > 1 && (
          <Link href={`${path}?page=${report.page - 1}`}>Previous</Link>
        )}
        {report.page * report.pageSize < report.count && (
          <Link href={`${path}?page=${report.page + 1}`}>Next</Link>
        )}
      </nav>
    </section>
  );
}
export function reportPage(value: string | undefined) {
  return Math.min(1000, Math.max(1, Number.parseInt(value || "1", 10) || 1));
}
