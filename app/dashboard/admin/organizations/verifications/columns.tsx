"use client";

import Link from "next/link";
import { createColumnHelper } from "@tanstack/react-table";
import { companyDocOptions } from "@/lib/options/organization.options";
import { Button } from "@/components/ui/button";
import { Small, Span } from "@/components/marketing/Typography";
import { getMediaUrl } from "@/lib/s3/media";
import { formatRelativeTime } from "@/lib/format-date";
import {
  features,
  type DataTableFeatures,
} from "@/components/ui/data-table-features";
import type { OrganizationReviewInput } from "@/lib/schemas/organization-review.schema";
import type { OrganizationVerificationRow } from "@/types/organization-types";

const columnHelper = createColumnHelper<
  DataTableFeatures,
  OrganizationVerificationRow
>();

export const verificationColumns = (
  onReview: (id: string, decision: OrganizationReviewInput["decision"]) => void,
) =>
  columnHelper.columns([
    columnHelper.display({
      id: "organisation",
      header: "Organisation",
      cell: ({ row }) => (
        <Span className="flex flex-col">
          <Span className="font-medium text-ink">
            {row.original.organizationName}
          </Span>
          <Small className="text-ink/50">
            {[row.original.registrationNumber, row.original.country]
              .filter(Boolean)
              .join(" · ") || "No registration number"}
          </Small>
        </Span>
      ),
    }),
    columnHelper.accessor("adminEmail", {
      header: "Contact",
      cell: (info) => (
        <Span className="text-sm text-ink/70">{info.getValue()}</Span>
      ),
    }),
    columnHelper.accessor("submittedAt", {
      header: "Submitted",
      cell: ({ row }) => (
        <Span className="text-sm text-ink/70">
          {formatRelativeTime(row.original.submittedAt)}
        </Span>
      ),
    }),
    columnHelper.display({
      id: "documents",
      header: "Documents",
      cell: ({ row }) => {
        const companyDocs = companyDocOptions.flatMap(
          ({ field, shortLabel }) => {
            const key = row.original[`${field}Key`];
            return key ? [{ label: shortLabel, key }] : [];
          },
        );

        return (
          <Span className="flex flex-col gap-1 text-sm">
            <Span className="flex flex-wrap gap-x-2 gap-y-0.5">
              {companyDocs.map((doc) => (
                <Link
                  key={doc.label}
                  className="font-medium text-blue-accent hover:underline"
                  href={getMediaUrl(doc.key)}
                  target="_blank"
                  rel="noreferrer"
                  prefetch={false}
                >
                  {doc.label}
                </Link>
              ))}
            </Span>
            <Small className="text-ink/50">
              {row.original.directorIdKeys.length} director{" "}
              {row.original.directorIdKeys.length === 1 ? "ID" : "IDs"}:{" "}
              {row.original.directorIdKeys.map((key, index) => (
                <Link
                  key={key}
                  className="mr-1.5 text-blue-accent hover:underline"
                  href={getMediaUrl(key)}
                  target="_blank"
                  rel="noreferrer"
                  prefetch={false}
                >
                  {index + 1}
                </Link>
              ))}
            </Small>
          </Span>
        );
      },
    }),
    columnHelper.display({
      id: "actions",
      header: "Review",
      cell: ({ row }) => (
        <Span className="flex gap-2">
          <Button
            variant="forest"
            size="sm"
            onClick={() => onReview(row.original.id, "approve")}
          >
            Approve
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onReview(row.original.id, "reject")}
          >
            Reject
          </Button>
        </Span>
      ),
    }),
  ]);
