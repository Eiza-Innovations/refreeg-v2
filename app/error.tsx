"use client";

import { PageErrorScreen } from "@/components/engagement/PageErrorScreen";
import { usePageError } from "@/hooks/use-page-error";
import type { RouteErrorProps } from "@/types/support-types";

export default function RouteError({ error }: RouteErrorProps) {
  usePageError(error);

  return <PageErrorScreen errorMessage={error.message} />;
}
