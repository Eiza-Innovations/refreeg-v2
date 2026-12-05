"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/api/client-error-reporter";
import { reloadOnceForStaleChunk } from "@/lib/errors/chunk-load";

export function usePageError(error: Error) {
  useEffect(() => {
    if (reloadOnceForStaleChunk(error)) return;
    reportClientError(error, { type: "react" });
    console.error(error);
  }, [error]);
}
