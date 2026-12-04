"use client";

import { Loader2, Upload } from "lucide-react";
import { ImageCropDialog } from "@/components/media/ImageCropDialog";
import { Small } from "@/components/marketing/Typography";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field-error";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useProofUpdateForm } from "@/hooks/use-proof-update-form";
import { MIN_PROOF_DESCRIPTION } from "@/lib/causes/proof-constants";
import { imageSpaces } from "@/lib/media/image-spaces";
import { proofMilestoneOptions } from "@/lib/options/proof-update.options";
import type { ProofUploadDialogProps } from "@/types/proof-types";
import { ProofFilesField } from "./proof-files-field";
import { ProofReceiptFields } from "./proof-receipt-fields";

export function ProofUploadDialog({
  causeId,
  causeTitle,
  pendingMilestones = [],
  trigger,
}: ProofUploadDialogProps) {
  const {
    open,
    handleOpenChange,
    form,
    setFormFields,
    errors,
    crop,
    submitting,
    submitError,
    handleSubmit,
  } = useProofUpdateForm({ causeId, pendingMilestones });

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="ink" className="rounded-xl">
            <Upload className="mr-2 h-4 w-4" /> Post fund-use update
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Post a fund-use update: {causeTitle}</DialogTitle>
          <DialogDescription>
            Updates go live on your campaign page once approved by the RefreeG
            team.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1">
            <Label htmlFor="proof-milestone">Milestone</Label>
            <Select
              value={form.milestone}
              onValueChange={(value) => setFormFields("milestone", value)}
            >
              <SelectTrigger id="proof-milestone" className="rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {proofMilestoneOptions.map(({ value, label }) => (
                  <SelectItem key={value} value={value}>
                    {label}
                    {pendingMilestones.includes(Number(value)) && " (required)"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <Label htmlFor="proof-description">
                How were the funds used?
              </Label>
              <Small className="text-ink/50">
                {form.description.trim().length}/{MIN_PROOF_DESCRIPTION} min
              </Small>
            </div>
            <Textarea
              id="proof-description"
              value={form.description}
              onChange={(e) => setFormFields("description", e.target.value)}
              placeholder="e.g. We purchased 40 bags of cement and paid the masons for week 2."
              rows={4}
            />
            <FieldError message={errors.description} />
          </div>

          <ProofReceiptFields
            form={form}
            errors={errors}
            onChange={setFormFields}
          />

          <ProofFilesField
            files={form.files}
            error={errors.files}
            onPick={(picked) => void crop.cropFiles(picked)}
            onRemove={(index) =>
              setFormFields(
                "files",
                form.files.filter((_, i) => i !== index),
              )
            }
          />

          <FieldError message={submitError} />

          <Button
            variant="ink"
            onClick={handleSubmit}
            disabled={submitting}
            className="w-full rounded-xl"
          >
            {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {submitting ? "Submitting…" : "Submit for review"}
          </Button>
        </div>
        <ImageCropDialog {...crop.dialogProps} space={imageSpaces.proof} />
      </DialogContent>
    </Dialog>
  );
}
