import { Suspense } from "react";
import { FraudRiskClient } from "./FraudRiskClient";
import { FraudRiskSkeleton } from "@/components/admin/campaign-analytics/FraudRiskSkeleton";

export const metadata = { title: "Fraud risk indicators" };

export default function Page() {
  return (
    <Suspense fallback={<FraudRiskSkeleton />}>
      <FraudRiskClient />
    </Suspense>
  );
}
