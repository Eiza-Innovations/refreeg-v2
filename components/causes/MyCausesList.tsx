import { Megaphone } from "lucide-react";
import { MyItemsEmptyState } from "@/components/dashboard/MyItemsEmptyState";
import { MyCauseCard } from "@/components/causes/MyCauseCard";
import {
  listOpenProofRequirements,
  pendingMilestonesFor,
} from "@/lib/causes/proof-compliance";
import { listUserCausesWithStatus } from "@/lib/causes/user-causes";
import { causeIdsWithCryptoDonations } from "@/lib/payments/breet-organizer-report";
import type { MyCausesListProps } from "@/types/cause-types";

const emptyCopy: Record<string, string> = {
  all: "You haven't created any campaigns yet.",
  approved: "You don't have any active campaigns.",
  suspended:
    "You don't have any suspended campaigns. Great job keeping them compliant!",
  pending: "You don't have any campaigns under review.",
  rejected: "You don't have any campaigns that need revision.",
};

export async function MyCausesList({ status, userId }: MyCausesListProps) {
  const [causes, cryptoCauseIds, requirements] = await Promise.all([
    listUserCausesWithStatus(
      userId,
      status === "suspended" ? "approved" : status,
    ),
    causeIdsWithCryptoDonations(userId),
    listOpenProofRequirements(userId),
  ]);
  const shown =
    status === "all"
      ? causes
      : causes.filter(
          (cause) => !!cause.compliance_paused === (status === "suspended"),
        );

  if (shown.length === 0) {
    return (
      <MyItemsEmptyState
        icon={<Megaphone className="h-6 w-6 text-ink/60" />}
        title="No campaigns here"
        description={emptyCopy[status] ?? emptyCopy.all}
        createHref="/dashboard/causes/create"
        createLabel="Start a campaign"
      />
    );
  }

  return (
    <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      {shown.map((cause) => (
        <MyCauseCard
          key={cause.id}
          cause={cause}
          hasCryptoDonations={cryptoCauseIds.has(cause.id)}
          pendingMilestones={pendingMilestonesFor(requirements, cause.id)}
        />
      ))}
    </div>
  );
}
