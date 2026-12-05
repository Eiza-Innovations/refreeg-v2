"use client";

import { ErrorPageLayout } from "@/components/engagement/ErrorPageLayout";
import { SupportErrorCta } from "@/components/engagement/SupportErrorCta";
import type { PageErrorScreenProps } from "@/types/support-types";

export function PageErrorScreen({
  title = "We hit an error loading this page",
  errorMessage,
  fullScreen,
}: PageErrorScreenProps) {
  return (
    <ErrorPageLayout fullScreen={fullScreen}>
      <SupportErrorCta
        title={title}
        description="Please follow us on X and join our Telegram community for customer support while we sort this out."
        errorMessage={errorMessage}
        // A full load, since client navigation would keep the broken build.
        onRetry={() => window.location.assign("/")}
        retryLabel="Go home"
      />
    </ErrorPageLayout>
  );
}
