"use client";

import { useDropzone } from "react-dropzone";
import { Button } from "./button";
import { FieldError } from "./field-error";
import { Icons } from "@/components/layout/Icons";
import { P, Small } from "@/components/marketing/Typography";
import { ImageCropDialog } from "@/components/media/ImageCropDialog";
import { useImageCrop } from "@/hooks/use-image-crop";
import { imageSpaces } from "@/lib/media/image-spaces";
import type { AcceptProp, ImageUploadProps } from "@/types/image-upload-types";

function toDropzoneAccept(
  accept?: AcceptProp,
): Record<string, string[]> | undefined {
  if (!accept) return undefined;
  if (typeof accept !== "string") return accept;
  const parts = accept
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  const result: Record<string, string[]> = {};
  for (const part of parts) {
    result[part] = [];
  }
  return result;
}

function acceptAllowsImages(accept: AcceptProp): boolean {
  if (typeof accept === "string") {
    return accept.split(",").some((p) => p.trim().startsWith("image"));
  }
  return Object.keys(accept).some((k) => k.startsWith("image"));
}

export function ImageUpload({
  onUpload,
  maxFiles = 1,
  accept = "image/*",
  description,
  space = imageSpaces.causeGallery,
  enableCrop = true,
  cropRequired = false,
  tone = "default",
}: ImageUploadProps) {
  const isNew = tone === "new";
  const canCrop = enableCrop && acceptAllowsImages(accept);
  const crop = useImageCrop({ onComplete: onUpload, required: cropRequired });
  const { getRootProps, getInputProps, isDragActive, fileRejections } =
    useDropzone({
      onDrop: (files: File[]) => {
        if (files.length === 0) return;
        if (canCrop) void crop.cropFiles(files);
        else onUpload(files);
      },
      maxFiles,
      accept: toDropzoneAccept(accept),
    });

  const rejection = fileRejections[0]?.errors[0];
  const uploadError =
    crop.error ??
    (rejection?.code === "file-invalid-type"
      ? "This file type is unsupported. Choose one of the formats listed above."
      : rejection?.message);

  return (
    <>
      <div
        {...getRootProps()}
        className={`border-2 border-dashed p-6 text-center cursor-pointer transition-colors ${
          isNew ? "rounded-xl bg-surface" : "rounded-lg"
        } ${
          isDragActive
            ? isNew
              ? "border-forest bg-forest/5"
              : "border-primary bg-primary/5"
            : isNew
              ? "border-hairline hover:border-forest/50"
              : "border-muted-foreground/25"
        }`}
      >
        <input {...getInputProps()} />
        <div className="flex flex-col items-center gap-2">
          <Icons.upload className="h-8 w-8 text-muted-foreground" />
          <div className="text-sm text-muted-foreground">
            {isDragActive ? (
              <P>Drop the files here ...</P>
            ) : (
              <P>
                Drag & drop files here, or{" "}
                <Button
                  variant="link"
                  className={`p-0 h-auto ${isNew ? "font-semibold text-forest" : ""}`}
                  type="button"
                >
                  click to select
                </Button>
              </P>
            )}
          </div>
          <Small>
            {description ||
              (maxFiles === 1
                ? "Upload a single file"
                : `Upload up to ${maxFiles} files`)}
          </Small>
          {canCrop && (
            <Small className="text-[11px] text-muted-foreground/80">
              {cropRequired
                ? "Crop the photo or keep it in full."
                : maxFiles === 1
                  ? "You can crop the image before it is added."
                  : "A crop step opens for each selected image."}
            </Small>
          )}
        </div>
      </div>
      <FieldError message={uploadError} />
      <ImageCropDialog {...crop.dialogProps} space={space} />
    </>
  );
}
