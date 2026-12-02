import Link from "next/link";
import type { BreetReportPagerProps } from "@/types/breet-report-types";

export function BreetReportPager({
  page,
  pageSize,
  count,
  href,
}: BreetReportPagerProps) {
  if (page <= 1 && page * pageSize >= count) return null;
  return (
    <nav
      aria-label="Report pages"
      className="flex gap-4 text-sm text-blue-accent"
    >
      {page > 1 && <Link href={href(page - 1)}>Previous</Link>}
      {page * pageSize < count && <Link href={href(page + 1)}>Next</Link>}
    </nav>
  );
}
