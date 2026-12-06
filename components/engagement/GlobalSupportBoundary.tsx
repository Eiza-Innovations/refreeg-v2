"use client";

import React from "react";
import { PageErrorScreen } from "@/components/engagement/PageErrorScreen";
import { reportClientError } from "@/lib/api/client-error-reporter";
import {
  errorMessageOf,
  reloadOnceForStaleChunk,
} from "@/lib/errors/chunk-load";
import type {
  SupportBoundaryProps,
  SupportBoundaryState,
} from "@/types/support-types";

export class GlobalSupportBoundary extends React.Component<
  SupportBoundaryProps,
  SupportBoundaryState
> {
  state: SupportBoundaryState = {
    hasError: false,
    errorMessage: null,
  };

  static getDerivedStateFromError(error: unknown): SupportBoundaryState {
    return {
      hasError: true,
      errorMessage: errorMessageOf(error),
    };
  }

  // These come from event handlers, background requests and other people's
  // scripts. The page still works, so report them and leave it on screen.
  private reportBackgroundError(
    error: unknown,
    type: "window" | "unhandled-rejection",
  ) {
    if (reloadOnceForStaleChunk(error)) return;
    reportClientError(error, { type });
    console.error(`[Background Error] ${errorMessageOf(error)}`, {
      url: window.location.href,
      timestamp: new Date().toISOString(),
      error,
    });
  }

  private handleWindowError = (event: ErrorEvent) => {
    if (!event.error && /^script error\.?$/i.test(event.message)) return;
    this.reportBackgroundError(event.error || event.message, "window");
  };

  private handleUnhandledRejection = (event: PromiseRejectionEvent) => {
    this.reportBackgroundError(event.reason, "unhandled-rejection");
  };

  componentDidCatch(error: unknown, errorInfo: React.ErrorInfo) {
    if (reloadOnceForStaleChunk(error)) return;
    reportClientError(error, {
      type: "react",
      componentStack: errorInfo.componentStack,
    });
    console.error(`[React Error] ${errorMessageOf(error)}`, {
      url: window.location.href,
      timestamp: new Date().toISOString(),
      componentStack: errorInfo.componentStack,
      error,
    });
  }

  componentDidMount() {
    window.addEventListener("error", this.handleWindowError);
    window.addEventListener(
      "unhandledrejection",
      this.handleUnhandledRejection,
    );
  }

  componentWillUnmount() {
    window.removeEventListener("error", this.handleWindowError);
    window.removeEventListener(
      "unhandledrejection",
      this.handleUnhandledRejection,
    );
  }

  render() {
    if (this.state.hasError) {
      return <PageErrorScreen errorMessage={this.state.errorMessage} />;
    }

    return this.props.children;
  }
}
