"use client";

import {
  HydrationBoundary,
  type HydrationBoundaryProps,
} from "@tanstack/react-query";

// Server layouts go through this so the boundary is loaded from the same client
// module graph as the app's QueryClientProvider.
export function ClientHydrationBoundary(props: HydrationBoundaryProps) {
  return <HydrationBoundary {...props} />;
}
