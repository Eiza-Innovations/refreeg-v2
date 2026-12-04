import Image from "next/image";
import type { CropImageLayerProps } from "@/types/image-crop-types";

export function CropImageLayer({ src, zoom, alt }: CropImageLayerProps) {
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes="(max-width: 768px) 100vw, 768px"
      unoptimized
      draggable={false}
      className="object-contain"
      style={{ transform: `scale(${zoom})` }}
    />
  );
}
