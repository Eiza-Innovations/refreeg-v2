"use client";

import { Loader2, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { P, Small, Span } from "@/components/marketing/Typography";
import { toast } from "@/hooks/use-toast";
import {
  uploadVerificationDocument,
  VERIFICATION_DOC_TYPES,
} from "@/lib/organization-verification-upload";
import type { DocUploaderProps } from "@/types/organization-types";

export function DocUploader({
  label,
  description,
  docs,
  multiple,
  isUploading,
  setIsUploading,
  onAdd,
  onRemove,
  inputLabel,
}: DocUploaderProps) {
  const handleUpload = async (file: File) => {
    setIsUploading(true);
    try {
      const result = await uploadVerificationDocument(file);
      if (!result.success) {
        toast({
          title: "Upload failed",
          description: result.error,
          variant: "destructive",
        });
        return;
      }
      onAdd({ key: result.key, name: file.name });
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <Card variant="surface" className="p-6 sm:p-8">
      <Eyebrow>{label}</Eyebrow>
      <P className="mt-1 text-ink/60 md:text-sm">{description}</P>
      {docs.length ? (
        <div className="mt-3 space-y-2">
          {docs.map((doc) => (
            <div
              key={doc.key}
              className="flex items-center justify-between rounded-lg border border-hairline bg-bone px-4 py-3"
            >
              <Small className="truncate font-medium text-ink">
                {doc.name}
              </Small>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => onRemove(doc.key)}
                aria-label={`Remove ${doc.name}`}
                className="h-8 w-8 text-ink/40 hover:text-rust"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      ) : null}
      {multiple || !docs.length ? (
        <Label className="mt-3 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-ink/30 px-4 py-8 text-sm text-ink/60 transition-colors hover:border-ink/60">
          {isUploading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <Upload className="h-5 w-5" />
          )}
          <Span className="text-sm text-ink/60">{inputLabel}</Span>
          <Input
            type="file"
            className="hidden"
            accept={VERIFICATION_DOC_TYPES.join(",")}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) handleUpload(file);
              event.target.value = "";
            }}
          />
        </Label>
      ) : null}
    </Card>
  );
}
