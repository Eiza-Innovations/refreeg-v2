import { Suspense } from "react";
import { DropOffClient } from "./DropOffClient";
import { DropOffSkeleton } from "@/components/admin/campaign-analytics/CampaignAnalyticsSkeleton";

export const metadata = { title: "Drop-off points" };

export default function Page() {
  return (
    <Suspense fallback={<DropOffSkeleton />}>
      <DropOffClient />
    </Suspense>
  );
}
