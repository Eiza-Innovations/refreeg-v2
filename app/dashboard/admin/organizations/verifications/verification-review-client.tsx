"use client";

import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { DataTable } from "@/components/ui/data-table";
import { toast } from "@/hooks/use-toast";
import { reviewOrganizationVerification } from "@/actions/admin/admin-organization-actions";
import type { OrganizationReviewInput } from "@/lib/schemas/organization-review.schema";
import type { OrganizationVerificationRow } from "@/types/organization-types";
import { verificationColumns } from "./columns";
import { RejectionDialog } from "./rejection-dialog";
import { ApprovalDialog } from "./approval-dialog";

export function VerificationReviewClient({
  initialSubmissions,
}: {
  initialSubmissions: OrganizationVerificationRow[];
}) {
  const [submissions, setSubmissions] = useState(initialSubmissions);
  const [rejecting, setRejecting] =
    useState<OrganizationVerificationRow | null>(null);
  const [approving, setApproving] =
    useState<OrganizationVerificationRow | null>(null);

  const reviewMutation = useMutation({
    mutationFn: async (input: OrganizationReviewInput) => {
      const result = await reviewOrganizationVerification(input);
      if (!result.success) throw new Error(result.error);
      return result;
    },
    onSuccess: (_data, variables) => {
      setSubmissions((prev) => prev.filter((row) => row.id !== variables.id));
      setApproving(null);
      setRejecting(null);
      toast({
        title:
          variables.decision === "approve"
            ? "Organisation verified"
            : "Submission rejected",
      });
    },
  });

  const closeDialogs = () => {
    setApproving(null);
    setRejecting(null);
    reviewMutation.reset();
  };

  const review = (input: OrganizationReviewInput) => {
    if (reviewMutation.isPending) return;
    reviewMutation.mutate(input);
  };

  const columns = useMemo(
    () =>
      verificationColumns((id, decision) => {
        const row = submissions.find((item) => item.id === id);
        if (!row) return;
        if (decision === "reject") setRejecting(row);
        else setApproving(row);
      }),
    [submissions],
  );

  return (
    <>
      <DataTable
        columns={columns}
        data={submissions}
        pageSize={10}
        pagination
        emptyMessage="No organisation submissions waiting."
      />
      <ApprovalDialog
        submission={approving}
        isPending={reviewMutation.isPending}
        error={reviewMutation.error?.message}
        onClose={closeDialogs}
        onConfirm={() =>
          approving && review({ id: approving.id, decision: "approve" })
        }
      />
      <RejectionDialog
        key={rejecting?.id ?? "closed"}
        submission={rejecting}
        isPending={reviewMutation.isPending}
        error={reviewMutation.error?.message}
        onClose={closeDialogs}
        onConfirm={(note) =>
          rejecting && review({ id: rejecting.id, decision: "reject", note })
        }
      />
    </>
  );
}
