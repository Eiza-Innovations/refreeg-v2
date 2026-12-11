import { AlertTriangle, Clock, PauseCircle } from "lucide-react";
import { CalloutBanner } from "@/components/ui/callout-banner";
import { pendingMilestonesFor } from "@/lib/causes/proof-compliance";
import { timeLeftLabel } from "@/lib/duration";
import { formatDate } from "@/lib/format-date";
import type { ProofRequirementCalloutProps } from "@/types/proof-types";
import { ProofUploadDialog } from "./proof-upload-dialog";

const rowClass = "flex-col sm:flex-row sm:items-center";
const iconClass = "h-5 w-5 shrink-0";
const percentList = (milestones: number[]) =>
  milestones.map((m) => `${m}%`).join(" and ");

/** One campaign's milestone state: suspended, due, or under review. */
export function ProofRequirementCallout({
  causeId,
  requirements,
}: ProofRequirementCalloutProps) {
  const { title, compliance_paused: paused } = requirements[0].cause;
  const due = requirements
    .filter((r) => r.status === "pending")
    .map((r) => r.milestone);
  const needInfo = requirements.filter((r) => Boolean(r.needInfo));
  const pending = pendingMilestonesFor(requirements, causeId);

  const upload = (
    <ProofUploadDialog
      causeId={causeId}
      causeTitle={title}
      pendingMilestones={pending}
    />
  );

  if (due.length === 0 && needInfo.length === 0) {
    return (
      <CalloutBanner
        variant="blue"
        icon={<Clock className={iconClass} />}
        title={`Update under review: “${title}”`}
        description={`Your ${percentList(requirements.map((r) => r.milestone))} fund-use update is with our team. We'll email you when it's approved.${paused ? " The campaign stays suspended until then." : ""}`}
      />
    );
  }

  if (due.length === 0 && needInfo.length > 0) {
    const firstInfo = needInfo[0].needInfo;
    const note = firstInfo?.message || firstInfo?.reason;
    return (
      <CalloutBanner
        variant="gold"
        className={rowClass}
        icon={<AlertTriangle className={`${iconClass} text-amber`} />}
        title={`More info needed: “${title}”`}
        description={
          note
            ? `${note} Reply on your ${percentList(needInfo.map((r) => r.milestone))} update.`
            : `Our team asked for more information on your ${percentList(needInfo.map((r) => r.milestone))} fund-use update.`
        }
        action={upload}
      />
    );
  }

  if (paused) {
    return (
      <CalloutBanner
        variant="rust"
        className={rowClass}
        icon={<PauseCircle className={`${iconClass} text-rust`} />}
        title={`“${title}” is suspended`}
        description="It's hidden from the platform and not accepting donations. Submit your fund-use update. The campaign goes live again once it's approved."
        action={upload}
      />
    );
  }

  // Requirements arrive most urgent first.
  const { deadline } = requirements.find((r) => r.status === "pending")!;

  return (
    <CalloutBanner
      variant="gold"
      className={rowClass}
      icon={<AlertTriangle className={iconClass} />}
      title={`Action needed: “${title}” crossed ${percentList(pending)} (${timeLeftLabel(deadline)})`}
      description={`Post a fund-use update by ${formatDate(deadline)} or the campaign will be paused and hidden.`}
      action={upload}
    />
  );
}
