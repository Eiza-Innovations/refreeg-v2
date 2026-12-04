"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { submitProofUpdate } from "@/actions/causes/proof-update-actions";
import { useImageCrop } from "@/hooks/use-image-crop";
import { useToast } from "@/hooks/use-toast";
import { useValidator } from "@/hooks/use-validator";
import {
  MAX_PROOF_DOC_BYTES,
  MAX_PROOF_FILES,
  MAX_PROOF_IMAGE_BYTES,
  MAX_PROOF_VIDEO_BYTES,
  mediaKind,
} from "@/lib/causes/proof-constants";
import { uploadFileWithPresign } from "@/lib/s3/upload-client";
import {
  proofUpdateSchema,
  type ProofUpdateFormFields,
} from "@/lib/schemas/proof-update.schema";
import type { ProofUploadDialogProps } from "@/types/proof-types";

const MAX_BYTES = {
  image: MAX_PROOF_IMAGE_BYTES,
  document: MAX_PROOF_DOC_BYTES,
  video: MAX_PROOF_VIDEO_BYTES,
};
const MEDIA_FOLDER = {
  image: "images",
  document: "documents",
  video: "videos",
} as const;

/** Form state, file picking and submit flow for a fund-use update. */
export function useProofUpdateForm({
  causeId,
  pendingMilestones = [],
}: Pick<ProofUploadDialogProps, "causeId" | "pendingMilestones">) {
  const initialForm: ProofUpdateFormFields = {
    milestone: String(pendingMilestones[0] ?? "general"),
    description: "",
    files: [],
    receiptTitle: "",
    vendor: "",
    receiptDate: "",
    amount: "",
    invoiceNumber: "",
  };
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(initialForm);
  const { errors, validate, clearError, setError } = useValidator({
    store: form,
    schema: proofUpdateSchema,
  });
  const { toast } = useToast();
  const router = useRouter();

  const setFormFields = <K extends keyof ProofUpdateFormFields>(
    key: K,
    value: ProofUpdateFormFields[K],
  ) => {
    setForm((current) => ({ ...current, [key]: value }));
    clearError(key);
  };

  const addFiles = (incoming: File[]) => {
    const next = [...form.files];
    let problem = "";
    for (const file of incoming) {
      const kind = mediaKind(file.type);
      if (next.length >= MAX_PROOF_FILES) {
        problem = `Maximum ${MAX_PROOF_FILES} files`;
      } else if (!kind) {
        problem = `Unsupported file type: ${file.name}`;
      } else if (file.size > MAX_BYTES[kind]) {
        problem = `${file.name} is too large`;
      } else {
        next.push(file);
      }
    }
    setFormFields("files", next);
    if (problem) setError("files", problem);
  };

  const crop = useImageCrop({ onComplete: addFiles });

  const submission = useMutation({
    mutationFn: async () => {
      const { files, ...fields } = form;
      const data = new FormData();
      data.append("causeId", causeId);
      for (const [key, value] of Object.entries(fields)) {
        data.append(key, value);
      }
      for (const file of files) {
        const { key } = await uploadFileWithPresign(file, {
          entityType: "causes",
          entityId: causeId,
          mediaType: MEDIA_FOLDER[mediaKind(file.type) ?? "image"],
        });
        data.append("media", JSON.stringify({ key, name: file.name }));
      }
      return submitProofUpdate(data);
    },
    onSuccess: (result) => {
      if (!result.success) return;
      toast({
        title: "Update submitted",
        description:
          "Our team will review it. You'll get an email once it's approved.",
      });
      setForm(initialForm);
      setOpen(false);
      router.refresh();
    },
  });

  const handleOpenChange = (next: boolean) => {
    // Pick up the latest pending milestone each time an untouched form opens.
    if (next && !form.description && form.files.length === 0) {
      setForm(initialForm);
      submission.reset();
    }
    setOpen(next);
  };

  const handleSubmit = () => {
    if (!validate() || submission.isPending) return;
    submission.mutate();
  };

  return {
    open,
    handleOpenChange,
    form,
    setFormFields,
    errors,
    crop,
    submitting: submission.isPending,
    submitError: submission.error?.message ?? submission.data?.error,
    handleSubmit,
  };
}
