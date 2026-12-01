"use client";

import { createColumnHelper } from "@tanstack/react-table";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  features,
  type DataTableFeatures,
} from "@/components/ui/data-table-features";
import { formatDateTime } from "@/lib/format-date";
import { emailAudienceOptions } from "@/lib/options/email-audience.options";
import type {
  AnnouncementItem,
  AnnouncementRowActions,
  AnnouncementStatus,
} from "@/types/email-types";
import { Span } from "@/components/marketing/Typography";

const columnHelper = createColumnHelper<DataTableFeatures, AnnouncementItem>();

const statusVariant: Record<AnnouncementStatus, BadgeProps["variant"]> = {
  scheduled: "pending",
  sending: "blue",
  sent: "forest",
  failed: "critical",
  cancelled: "outline",
};

export const announcementColumns = ({
  onEdit,
  onCancel,
}: AnnouncementRowActions) =>
  columnHelper.columns([
    columnHelper.accessor("title", {
      header: "Announcement",
      cell: (info) => (
        <Span className="font-medium text-ink">{info.getValue()}</Span>
      ),
    }),
    columnHelper.display({
      id: "audience",
      header: "Audience",
      cell: ({ row }) => (
        <Span className="text-sm text-ink/70">
          {emailAudienceOptions.find((o) => o.value === row.original.audience)
            ?.label ?? row.original.audience}
          {row.original.customAudience && " · custom"}
        </Span>
      ),
    }),
    columnHelper.display({
      id: "status",
      header: "Status",
      cell: ({ row }) => (
        <div className="space-y-1">
          <Badge variant={statusVariant[row.original.status]}>
            {row.original.status}
          </Badge>
          {row.original.failureReason && (
            <Span className="block max-w-[220px] text-xs text-rust">
              {row.original.failureReason}
            </Span>
          )}
        </div>
      ),
    }),
    columnHelper.display({
      id: "when",
      header: "When",
      cell: ({ row }) => (
        <Span className="text-sm text-ink/70">
          {formatDateTime(row.original.completedAt ?? row.original.scheduledAt)}
        </Span>
      ),
    }),
    columnHelper.display({
      id: "delivery",
      header: "Delivered",
      cell: ({ row }) => (
        <Span className="text-sm text-ink/70">
          {row.original.sentCount.toLocaleString()} of{" "}
          {row.original.recipientCount.toLocaleString()}
          {row.original.failedCount > 0 &&
            ` · ${row.original.failedCount.toLocaleString()} failed`}
        </Span>
      ),
    }),
    columnHelper.display({
      id: "actions",
      header: "",
      cell: ({ row }) =>
        row.original.status === "scheduled" ? (
          <div className="flex justify-end gap-2">
            <Button
              variant="surface"
              size="sm"
              onClick={() => onEdit(row.original.id)}
            >
              Edit
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onCancel(row.original)}
            >
              Cancel
            </Button>
          </div>
        ) : null,
    }),
  ]);
