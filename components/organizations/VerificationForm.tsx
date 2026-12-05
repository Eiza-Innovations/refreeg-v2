"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "nextjs-toploader/app";
import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CalloutBanner } from "@/components/ui/callout-banner";
import { FieldError } from "@/components/ui/field-error";
import { useValidator } from "@/hooks/use-validator";
import { toast } from "@/hooks/use-toast";
import { organizationVerificationSchema } from "@/lib/schemas/organization-verification.schema";
import { createOrganizationVerification } from "@/actions/users/organization-actions";
import { companyDocOptions } from "@/lib/options/organization.options";
import type { companyDocKeys } from "@/lib/organizations/documents";
import { DocUploader } from "./DocUploader";
import { VerificationStatusBanner } from "./VerificationStatusBanner";
import type {
  VerificationDocField,
  VerificationFormProps,
  VerificationFormStore,
} from "@/types/organization-types";

export function VerificationForm({
  verificationStatus,
  submission,
  canSubmit,
  redirectTo = "/onboarding",
}: VerificationFormProps) {
  const router = useRouter();
  const [form, setForm] = useState<VerificationFormStore>(() => ({
    ...(Object.fromEntries(
      companyDocOptions.map(({ field }) => [field, null]),
    ) as Record<VerificationDocField, null>),
    directorDocs: [],
  }));
  const [isUploading, setIsUploading] = useState(false);

  const setFormFields = <K extends keyof VerificationFormStore>(
    key: K,
    value: VerificationFormStore[K],
  ) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const payload = {
    ...(Object.fromEntries(
      companyDocOptions.map(({ field }) => [
        `${field}Key`,
        form[field]?.key || "",
      ]),
    ) as Record<(typeof companyDocKeys)[number], string>),
    directorIdKeys: form.directorDocs.map((doc) => doc.key),
  };

  const { errors, validate } = useValidator({
    store: payload,
    schema: organizationVerificationSchema,
  });

  const submitMutation = useMutation({
    mutationFn: async () => {
      const result = await createOrganizationVerification(payload);
      if (!result.success) throw new Error(result.error);
      return result;
    },
    onSuccess: () => {
      toast({
        title: "Documents submitted",
        description: "We will email you when the manual review is done.",
      });
      router.push(redirectTo);
      router.refresh();
    },
  });

  const handleSubmit = () => {
    if (!validate()) return;
    if (submitMutation.isPending || isUploading) return;
    submitMutation.mutate();
  };

  const isLocked =
    verificationStatus === "approved" ||
    verificationStatus === "pending" ||
    !canSubmit;

  if (isLocked) {
    return (
      <VerificationStatusBanner
        verificationStatus={verificationStatus}
        canSubmit={canSubmit}
        redirectTo={redirectTo}
      />
    );
  }

  return (
    <div className="mt-8 space-y-6">
      {verificationStatus === "rejected" ? (
        <CalloutBanner
          variant="rust"
          title="Your last submission was rejected."
          description={
            submission?.note ||
            "Check that names and numbers match your registration documents, then upload again."
          }
        />
      ) : null}

      {companyDocOptions.map((item) => {
        const current = form[item.field];
        return (
          <div key={item.field}>
            <DocUploader
              label={item.label}
              description={item.description}
              docs={current ? [current] : []}
              multiple={false}
              isUploading={isUploading}
              setIsUploading={setIsUploading}
              inputLabel={
                item.required ? "Click to upload" : "Upload (optional)"
              }
              onAdd={(doc) => setFormFields(item.field, doc)}
              onRemove={() => setFormFields(item.field, null)}
            />
            <FieldError message={errors[`${item.field}Key`]} />
          </div>
        );
      })}

      <div>
        <DocUploader
          label="Directors / Trustees Government IDs *"
          description="Valid NIN, International Passport, Driver's License, or PVC for directors/trustees. Upload 1 to 5 files (PDF or image)."
          docs={form.directorDocs}
          multiple
          isUploading={isUploading}
          setIsUploading={setIsUploading}
          inputLabel="Add a director or trustee ID"
          onAdd={(doc) =>
            setForm((prev) => ({
              ...prev,
              directorDocs: [...prev.directorDocs, doc],
            }))
          }
          onRemove={(key) =>
            setForm((prev) => ({
              ...prev,
              directorDocs: prev.directorDocs.filter(
                (item) => item.key !== key,
              ),
            }))
          }
        />
        <FieldError message={errors.directorIdKeys} />
      </div>

      <FieldError message={submitMutation.error?.message} />

      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant="ink"
          onClick={handleSubmit}
          disabled={submitMutation.isPending || isUploading}
          className="h-12 px-10"
        >
          {submitMutation.isPending ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Submitting...
            </>
          ) : (
            "Submit for review"
          )}
        </Button>
        {redirectTo === "/onboarding" ? (
          <Link
            href="/onboarding"
            className="text-sm font-medium text-ink/60 transition-colors hover:text-ink"
          >
            Back to checklist
          </Link>
        ) : null}
      </div>
    </div>
  );
}
