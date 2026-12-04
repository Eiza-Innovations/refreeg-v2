"use client";

import Image from "next/image";
import { useMutation } from "@tanstack/react-query";
import { FieldError } from "@/components/ui/field-error";
import { ImageUpload } from "@/components/ui/image-upload";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fieldClass } from "@/components/ui/field-styles";
import { imageSpaces } from "@/lib/media/image-spaces";
import { uploadFileWithPresign } from "@/lib/s3/upload-client";
import { ALT_MAX, URL_MAX } from "@/lib/schemas/email-announcement.schema";
import { blockErrorKey, blockFieldId } from "@/lib/email/block-field";
import type { BlockFieldProps, ImageBlock } from "@/types/email-types";

export function ImageBlockField({
  block,
  index,
  errors,
  onChange,
}: BlockFieldProps<ImageBlock>) {
  const upload = useMutation({
    mutationFn: (file: File) =>
      uploadFileWithPresign(file, {
        entityType: "emails",
        mediaType: "images",
      }),
    onSuccess: ({ key }) => onChange({ key }),
  });

  return (
    <div className="space-y-3">
      {block.key ? (
        <div className="relative aspect-video overflow-hidden rounded-lg border border-hairline bg-bone">
          <Image
            src={`/api/s3/image?presentation=raw&key=${encodeURIComponent(block.key)}`}
            alt={block.alt || "Email image"}
            fill
            sizes="(max-width: 768px) 100vw, 600px"
            className="object-contain"
            unoptimized
          />
        </div>
      ) : null}
      <ImageUpload
        tone="new"
        space={imageSpaces.email}
        maxFiles={1}
        accept="image/jpeg,image/png,image/webp,image/gif"
        description={
          upload.isPending
            ? "Uploading…"
            : block.key
              ? "Drop a new image to replace this one"
              : "JPEG, PNG, WebP or GIF, up to 10MB"
        }
        onUpload={([file]) => file && !upload.isPending && upload.mutate(file)}
      />
      <FieldError
        message={upload.error?.message ?? errors[blockErrorKey(index, "key")]}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={blockFieldId(block.id, "alt")}>
            Image description
          </Label>
          <Input
            className={fieldClass}
            id={blockFieldId(block.id, "alt")}
            value={block.alt}
            maxLength={ALT_MAX}
            placeholder="Volunteers handing out water"
            onChange={(event) => onChange({ alt: event.target.value })}
          />
          <FieldError message={errors[blockErrorKey(index, "alt")]} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={blockFieldId(block.id, "href")}>
            Opens when tapped (optional)
          </Label>
          <Input
            className={fieldClass}
            id={blockFieldId(block.id, "href")}
            value={block.href}
            maxLength={URL_MAX}
            placeholder="https://… or /causes"
            onChange={(event) => onChange({ href: event.target.value })}
          />
          <FieldError message={errors[blockErrorKey(index, "href")]} />
        </div>
      </div>
    </div>
  );
}
