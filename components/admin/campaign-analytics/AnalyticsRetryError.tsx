import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import type { AnalyticsRetryErrorProps } from "@/types/campaign-analytics-types";

export function AnalyticsRetryError({
  error,
  onRetry,
  title,
  className,
}: AnalyticsRetryErrorProps) {
  return (
    <EmptyState
      className={className}
      icon={<AlertTriangle className="h-6 w-6 text-rust" />}
      title={title}
      description={error}
      action={
        <Button variant="surface" size="sm" onClick={onRetry}>
          <RefreshCw className="mr-2 h-3.5 w-3.5" />
          Try again
        </Button>
      }
    />
  );
}
