"use client";

import { PageErrorScreen } from "@/components/engagement/PageErrorScreen";
import { usePageError } from "@/hooks/use-page-error";
import type { RouteErrorProps } from "@/types/support-types";

export default function GlobalError({ error }: RouteErrorProps) {
  usePageError(error);

  return (
    <html lang="en">
      <body className="bg-cream font-montserrat antialiased">
        <PageErrorScreen
          title="We hit an unrecoverable error"
          errorMessage={error.message}
          fullScreen
        />
      </body>
    </html>
  );
}
