"use client";

import { useRef, useState } from "react";
import {
  isCroppable,
  loadImage,
  readFileAsDataUrl,
} from "@/lib/media/crop-image";
import type {
  CropBatch,
  CropSession,
  UseImageCropOptions,
} from "@/types/image-crop-types";

/** Queues picked images through the crop dialog; other files pass through. */
export function useImageCrop({
  onComplete,
  required = false,
}: UseImageCropOptions) {
  const [session, setSession] = useState<CropSession | null>(null);
  const [error, setError] = useState<string>();
  const batchRef = useRef<CropBatch | null>(null);

  const cancel = () => {
    batchRef.current = null;
    setSession(null);
  };

  const openNext = async (batch: CropBatch) => {
    while (batch.position < batch.imageIndexes.length) {
      const file = batch.files[batch.imageIndexes[batch.position]];
      try {
        const src = await readFileAsDataUrl(file);
        const image = await loadImage(src);
        setSession({
          file,
          src,
          imageAspect: image.naturalWidth / image.naturalHeight,
          current: batch.position + 1,
          total: batch.imageIndexes.length,
        });
        return;
      } catch (loadError) {
        console.error("Failed to prepare image crop preview:", loadError);
        if (required) {
          cancel();
          setError(
            "Could not open the crop editor for this image. Try another JPG, PNG, or WebP file.",
          );
          return;
        }
        batch.position += 1;
      }
    }

    cancel();
    onComplete(batch.results);
  };

  const cropFiles = async (files: File[]) => {
    setError(undefined);
    const imageIndexes = files.flatMap((file, index) =>
      isCroppable(file) ? [index] : [],
    );
    if (imageIndexes.length === 0) {
      onComplete(files);
      return;
    }

    const batch = { files, imageIndexes, position: 0, results: [...files] };
    batchRef.current = batch;
    await openNext(batch);
  };

  const apply = async (file: File) => {
    const batch = batchRef.current;
    if (!batch) return;
    batch.results[batch.imageIndexes[batch.position]] = file;
    batch.position += 1;
    await openNext(batch);
  };

  return {
    cropFiles,
    error,
    dialogProps: { session, required, onApply: apply, onCancel: cancel },
  };
}
