import { Small } from "@/components/marketing/Typography";
import { CropImageLayer } from "@/components/media/CropImageLayer";
import { Eyebrow } from "@/components/ui/eyebrow";
import { cn } from "@/lib/utils";
import type { CropPreviewProps } from "@/types/image-crop-types";

/** Live view of the selection, shaped like the space it will fill. */
export function CropPreview({
  src,
  zoom,
  rect,
  aspect,
  space,
}: CropPreviewProps) {
  return (
    <div className="flex flex-col items-center gap-2">
      <Eyebrow>Preview</Eyebrow>
      <div
        data-crop-preview
        className={cn(
          "relative overflow-hidden border border-hairline bg-bone",
          space.previewClass,
        )}
        style={{ aspectRatio: aspect }}
      >
        {/* Replays the crop frame, scaled so the selection fills this box. */}
        <div
          className="absolute"
          style={{
            width: `${(100 / rect.width) * 100}%`,
            height: `${(100 / rect.height) * 100}%`,
            left: `${(-rect.x / rect.width) * 100}%`,
            top: `${(-rect.y / rect.height) * 100}%`,
          }}
        >
          <CropImageLayer
            src={src}
            zoom={zoom}
            alt={`${space.label} preview`}
          />
        </div>
      </div>
      <Small>{space.label}</Small>
    </div>
  );
}
