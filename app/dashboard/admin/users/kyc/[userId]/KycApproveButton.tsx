"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "nextjs-toploader/app";
import { CheckCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { updateVerificationStatus } from "@/actions/users/kyc-actions";

interface KycApproveButtonProps {
  kycId: string;
  applicantFirstName?: string | null;
  tab: string;
  disabled?: boolean;
}

export function KycApproveButton({
  kycId,
  applicantFirstName,
  tab,
  disabled,
}: KycApproveButtonProps) {
  const router = useRouter();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const approveMutation = useMutation({
    mutationFn: () => updateVerificationStatus(kycId, "approved"),
    onSuccess: ({ error }) => {
      if (error) {
        setSubmitError(error);
        return;
      }
      router.push(
        `/dashboard/admin/users/kyc?tab=${tab}&flash=approved&name=${encodeURIComponent(
          applicantFirstName || "The applicant",
        )}&kycId=${kycId}`,
      );
    },
    onError: (mutationError) => {
      setSubmitError(mutationError.message);
    },
  });

  const pending = approveMutation.isPending;

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="ink"
        className="w-full"
        aria-label="Approve KYC"
        disabled={disabled || pending}
        onClick={() => {
          setSubmitError(null);
          approveMutation.mutate();
        }}
      >
        {pending ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Approving...
          </>
        ) : (
          <>
            <CheckCircle className="mr-2 h-4 w-4" />
            Approve identity
          </>
        )}
      </Button>
      {submitError && <FieldError message={submitError} />}
    </div>
  );
}
