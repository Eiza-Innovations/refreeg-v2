import Link from "next/link";
import { BarChart3, PencilLine, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CalloutBanner } from "@/components/ui/callout-banner";
import { Small } from "@/components/marketing/Typography";
import { MyItemCard } from "@/components/dashboard/MyItemCard";
import { CauseDropdown } from "@/components/causes/CauseDropdown";
import { formatNaira } from "@/components/giving/format";
import { formatDate } from "@/lib/format-date";
import { myCauseStatusOptions } from "@/lib/options/cause.options";
import { optionLabel } from "@/lib/options/option-label";
import { goalPercent } from "@/lib/progress";
import { CAUSE_STATUS_VARIANT } from "@/lib/causes/campaign-constants";
import type { CauseStatusKey, MyCauseCardProps } from "@/types/cause-types";

function statusKey(cause: MyCauseCardProps["cause"]): CauseStatusKey {
  if (cause.compliance_paused) return "suspended";
  return cause.status in CAUSE_STATUS_VARIANT
    ? (cause.status as CauseStatusKey)
    : "rejected";
}

function causeNotice(status: CauseStatusKey, rejectionReason?: string | null) {
  if (status === "suspended") {
    return (
      <CalloutBanner
        variant="gold"
        title="Campaign suspended"
        description="Post the fund-use update shown above to bring it back."
      />
    );
  }
  if (status === "rejected" && rejectionReason) {
    return (
      <CalloutBanner
        variant="rust"
        title="Reviewer note"
        description={rejectionReason}
      />
    );
  }
  return null;
}

function causeAction(
  status: CauseStatusKey,
  causeId: string,
  hasCryptoDonations: boolean,
) {
  if (status === "approved") {
    return (
      <div className="space-y-2">
        <Button asChild variant="ink" className="h-10 w-full rounded-xl">
          <Link href={`/dashboard/causes/${causeId}/analytics`}>
            <BarChart3 className="mr-2 h-4 w-4" />
            View analytics
          </Link>
        </Button>
        {hasCryptoDonations && (
          <Button asChild variant="surface" className="h-10 w-full rounded-xl">
            <Link href={`/dashboard/causes/crypto?cause=${causeId}`}>
              <Wallet className="mr-2 h-4 w-4" />
              Crypto payouts
            </Link>
          </Button>
        )}
      </div>
    );
  }
  if (status === "pending") {
    return (
      <Small className="block text-center text-ink/60">
        Awaiting approval. We will email you.
      </Small>
    );
  }
  if (status === "rejected") {
    return (
      <Button asChild variant="surface" className="h-10 w-full rounded-xl">
        <Link href={`/dashboard/causes/${causeId}/edit`}>
          <PencilLine className="mr-2 h-4 w-4" />
          Revise and resubmit
        </Link>
      </Button>
    );
  }
  return null;
}

/** One campaign in the My campaigns grid. */
export function MyCauseCard({
  cause,
  hasCryptoDonations = false,
}: MyCauseCardProps) {
  const raised = Number(cause.raised) || 0;
  const goal = Number(cause.goal) || 0;
  const status = statusKey(cause);

  return (
    <MyItemCard
      tone="surface"
      status={{
        label: optionLabel(myCauseStatusOptions, status),
        variant: CAUSE_STATUS_VARIANT[status],
      }}
      eyebrow={cause.category}
      menu={<CauseDropdown causeId={cause.id} causeSlug={cause.slug} />}
      title={cause.title}
      href={`/causes/${cause.slug || cause.id}`}
      description={cause.description}
      value={formatNaira(raised)}
      valueNote={`of ${formatNaira(goal)}`}
      percent={goalPercent(raised, goal)}
      meta={`Created ${formatDate(cause.created_at)} · Updated ${formatDate(cause.updated_at)}`}
      notice={causeNotice(status, cause.rejection_reason)}
      action={causeAction(status, cause.id, hasCryptoDonations)}
    />
  );
}
