"use client";

import { useRef, useState } from "react";
import { CropImageLayer } from "@/components/media/CropImageLayer";
import { clampCropRect } from "@/lib/media/crop-image";
import { cn } from "@/lib/utils";
import type { CropFrameProps, CropRect } from "@/types/image-crop-types";

/** The photo with a draggable selection that matches the target space. */
export function CropFrame({
  frameRef,
  src,
  zoom,
  rect,
  bounds,
  aspect,
  onMove,
}: CropFrameProps) {
  const dragRef = useRef<{ x: number; y: number; rect: CropRect } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const endDrag = () => {
    dragRef.current = null;
    setIsDragging(false);
  };

  return (
    <div
      ref={frameRef}
      className="relative mx-auto w-full select-none overflow-hidden rounded-xl bg-ink"
      style={{ aspectRatio: aspect, maxWidth: `${45 * aspect}vh` }}
    >
      <CropImageLayer src={src} zoom={zoom} alt="Crop preview" />
      <div
        data-crop-selection="fixed-aspect"
        className={cn(
          "absolute touch-none border-2 border-surface shadow-[0_0_0_9999px_hsl(var(--ink)/0.55)]",
          isDragging ? "cursor-grabbing" : "cursor-grab",
        )}
        style={{
          left: `${rect.x}%`,
          top: `${rect.y}%`,
          width: `${rect.width}%`,
          height: `${rect.height}%`,
        }}
        onPointerDown={(event) => {
          dragRef.current = { x: event.clientX, y: event.clientY, rect };
          setIsDragging(true);
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const drag = dragRef.current;
          const frame = frameRef.current;
          if (!drag || !frame) return;
          const dx = ((event.clientX - drag.x) / frame.clientWidth) * 100;
          const dy = ((event.clientY - drag.y) / frame.clientHeight) * 100;
          const moved = {
            ...drag.rect,
            x: drag.rect.x + dx,
            y: drag.rect.y + dy,
          };
          onMove(clampCropRect(moved, bounds, zoom));
        }}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      />
    </div>
  );
}
