import { Span } from "@/components/marketing/Typography";
import type { DonorRowProps } from "@/types/campaign-view-types";

/** Single donor name + formatted amount row shared between sidebar and modal. */
export function DonorRow({ donor, bordered = false }: DonorRowProps) {
  return (
    <div
      className={
        bordered
          ? "flex items-center justify-between border-b border-hairline pb-2.5 last:border-b-0 last:pb-0"
          : "flex items-center justify-between"
      }
    >
      <Span className="truncate pr-3 text-sm text-ink/80">{donor.name}</Span>
      <Span className="shrink-0 text-sm font-medium tabular-nums text-forest">
        ₦{Number(donor.amount).toLocaleString()}
      </Span>
    </div>
  );
}
