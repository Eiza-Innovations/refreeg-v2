import { listOpenProofRequirements } from "@/lib/causes/proof-compliance";
import type { ProofComplianceBannerProps } from "@/types/proof-types";
import { ProofRequirementCallout } from "./proof-requirement-callout";

export async function ProofComplianceBanner({
  userId,
}: ProofComplianceBannerProps) {
  const requirements = await listOpenProofRequirements(userId);
  if (requirements.length === 0) return null;

  const causeIds = [...new Set(requirements.map((r) => r.cause_id))];

  return (
    <div className="space-y-3">
      {causeIds.map((causeId) => (
        <ProofRequirementCallout
          key={causeId}
          causeId={causeId}
          requirements={requirements.filter((r) => r.cause_id === causeId)}
        />
      ))}
    </div>
  );
}
