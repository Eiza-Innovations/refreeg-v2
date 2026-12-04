"use client";

import { useRef, useState } from "react";
import { P, Small } from "@/components/marketing/Typography";
import { CropFrame } from "@/components/media/CropFrame";
import { CropPreview } from "@/components/media/CropPreview";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field-error";
import { Slider } from "@/components/ui/slider";
import {
  clampCropRect,
  createCroppedImage,
  fitImageToAspect,
  getCropSetup,
} from "@/lib/media/crop-image";
import type { CropEditorProps } from "@/types/image-crop-types";

export function CropEditor({
  session,
  space,
  required,
  onApply,
  onCancel,
}: CropEditorProps) {
  const { file, src, imageAspect } = session;
  const [setup] = useState(() => getCropSetup(imageAspect, space.aspect));
  const [view, setView] = useState({ zoom: 1, rect: setup.cropRect });
  const [isWorking, setIsWorking] = useState(false);
  const [error, setError] = useState<string>();
  const frameRef = useRef<HTMLDivElement | null>(null);
  const output = {
    targetWidth: space.outputWidth,
    targetHeight: space.outputHeight,
  };
  const shared = {
    src,
    zoom: view.zoom,
    rect: view.rect,
    aspect: space.aspect,
  };

  const run = async (build: () => Promise<File>) => {
    setIsWorking(true);
    setError(undefined);
    try {
      await onApply(await build());
    } catch (buildError) {
      console.error("Failed to prepare image:", buildError);
      setError(
        "Could not prepare this photo. Try another JPG, PNG, or WebP file.",
      );
    } finally {
      setIsWorking(false);
    }
  };

  const applyCrop = () =>
    run(() =>
      createCroppedImage({
        file,
        src,
        zoom: view.zoom,
        rect: view.rect,
        frameWidth: frameRef.current?.clientWidth ?? 0,
        frameHeight: frameRef.current?.clientHeight ?? 0,
        ...output,
      }),
    );

  const keepWhole = () =>
    run(async () =>
      required
        ? fitImageToAspect({ file, src, aspect: space.aspect, ...output })
        : file,
    );

  return (
    <div className="space-y-4">
      <CropFrame
        {...shared}
        frameRef={frameRef}
        bounds={setup.bounds}
        onMove={(rect) => setView((current) => ({ ...current, rect }))}
      />
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <P className="text-xs text-ink/60 md:text-xs">
            Drag the frame to position the crop, then use zoom for a tighter
            shot.
          </P>
          <Small>Zoom</Small>
        </div>
        <Slider
          aria-label="Zoom"
          min={1}
          max={2.5}
          step={0.01}
          value={[view.zoom]}
          onValueChange={([zoom]) =>
            setView((current) => ({
              zoom,
              rect: clampCropRect(current.rect, setup.bounds, zoom),
            }))
          }
          trackClassName="bg-cream-muted"
          rangeClassName="bg-forest"
          thumbClassName="border-forest bg-surface"
        />
      </div>
      <CropPreview {...shared} space={space} />
      <FieldError message={error} />
      <DialogFooter className="gap-2 sm:gap-0">
        <Button
          type="button"
          variant="surface"
          onClick={onCancel}
          disabled={isWorking}
        >
          Cancel
        </Button>
        <Button
          type="button"
          variant="surface"
          onClick={keepWhole}
          disabled={isWorking}
        >
          {required ? "Keep full photo" : "Use Original"}
        </Button>
        <Button
          type="button"
          variant="ink"
          onClick={applyCrop}
          disabled={isWorking}
        >
          {isWorking ? "Preparing..." : "Apply"}
        </Button>
      </DialogFooter>
    </div>
  );
}
