import { Suspense } from "react";
import { FundingVelocityClient } from "./FundingVelocityClient";
import { FundingVelocitySkeleton } from "@/components/admin/campaign-analytics/CampaignAnalyticsSkeleton";

export const metadata = { title: "Funding velocity" };

export default function Page() {
  return (
    <Suspense fallback={<FundingVelocitySkeleton />}>
      <FundingVelocityClient />
    </Suspense>
  );
}
