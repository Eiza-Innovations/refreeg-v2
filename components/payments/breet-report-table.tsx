import Link from "next/link";
import type { BreetReportTableProps } from "@/types/breet-report-types";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function BreetReportTable({
  report,
  path,
  admin = false,
}: BreetReportTableProps) {
  const display = (value: string | null | undefined, unit = "") =>
    value == null ? "Not reported" : `${unit}${value}`;
  return (
    <section className="space-y-4 rounded-2xl border border-hairline bg-surface p-4 sm:p-6">
      <p className="text-sm text-ink/70">
        {report.count} recorded deposits.{" "}
        {admin
          ? `Environment: ${report.environment}. Gross conversion includes any charges paid by the giver.`
          : "Bank payments are shown when confirmed by our payment provider."}
      </p>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              {[
                "Reference / campaign",
                "USDT received",
                "Donation value (NGN)",
                ...(admin
                  ? ["Gross NGN", "Breet fee USD", "Resolution fee USD"]
                  : []),
                "Donation status",
                "Bank payment",
                "Paid to bank (NGN)",
                ...(admin ? ["Withdrawal fee NGN"] : []),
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
                <TableCell>{display(row.donationValue)}</TableCell>
                {admin && (
                  <>
                    <TableCell>{display(row.gross)}</TableCell>
                    <TableCell>{display(row.feeUsd)}</TableCell>
                    <TableCell>{display(row.flagFeeUsd)}</TableCell>
                  </>
                )}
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
                  {{
                    settled: "Paid to bank",
                    unconfirmed: "Awaiting bank payment",
                    not_ready: "Awaiting donation",
                    processing: "Processing",
                    failed: "Payment unsuccessful",
                    review_required: "Under review",
                  }[row.settlementStatus] ?? row.settlementStatus}
                </TableCell>
                <TableCell>{display(row.payout)}</TableCell>
                {admin && <TableCell>{display(row.payoutFee)}</TableCell>}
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
