import type { CropRect } from "@/types/image-crop-types";

export const readFileAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

export const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });

// GIFs are skipped because a canvas crop would drop the animation.
export const isCroppable = (file: File) =>
  file.type.startsWith("image/") && file.type !== "image/gif";

/** Rects are percentages of a frame that has the target aspect ratio. */
export function getCropSetup(imageAspect: number, cropAspect: number) {
  const safeImageAspect =
    Number.isFinite(imageAspect) && imageAspect > 0 ? imageAspect : cropAspect;
  const width = Math.min(100, (safeImageAspect / cropAspect) * 100);
  const height = Math.min(100, (cropAspect / safeImageAspect) * 100);
  const bounds: CropRect = {
    x: (100 - width) / 2,
    y: (100 - height) / 2,
    width,
    height,
  };
  const size = Math.min(width, height);
  return {
    bounds,
    cropRect: {
      x: (100 - size) / 2,
      y: (100 - size) / 2,
      width: size,
      height: size,
    },
  };
}

/** Keeps the selection on the image after a drag or a zoom change. */
export function clampCropRect(
  rect: CropRect,
  bounds: CropRect,
  zoom: number,
): CropRect {
  const clampAxis = (
    value: number,
    size: number,
    start: number,
    length: number,
  ) => {
    const zoomedStart = 50 + (start - 50) * zoom;
    const min = Math.max(0, zoomedStart);
    const max = Math.min(100, zoomedStart + length * zoom) - size;
    return Math.max(min, Math.min(max, value));
  };

  return {
    ...rect,
    x: clampAxis(rect.x, rect.width, bounds.x, bounds.width),
    y: clampAxis(rect.y, rect.height, bounds.y, bounds.height),
  };
}

async function canvasToFile(
  canvas: HTMLCanvasElement,
  name: string,
  mimeType: "image/jpeg" | "image/png",
) {
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, mimeType, 0.92);
  });
  if (!blob) throw new Error("Could not create the image");

  const extension = mimeType === "image/png" ? "png" : "jpg";
  return new File([blob], `${name}.${extension}`, {
    type: mimeType,
    lastModified: Date.now(),
  });
}

function createCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable");
  return { canvas, context };
}

const baseName = (file: File) => file.name.replace(/\.[^/.]+$/, "");

/** Keeps the whole photo and fills the edges with a blurred copy of it. */
export async function fitImageToAspect({
  file,
  src,
  aspect,
  targetWidth = 1600,
  targetHeight = Math.round(targetWidth / aspect),
}: {
  file: File;
  src: string;
  aspect: number;
  targetWidth?: number;
  targetHeight?: number;
}) {
  const image = await loadImage(src);
  const { canvas, context } = createCanvas(targetWidth, targetHeight);
  const drawCentered = (scale: number) => {
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    context.drawImage(
      image,
      (targetWidth - width) / 2,
      (targetHeight - height) / 2,
      width,
      height,
    );
  };
  const widthScale = targetWidth / image.naturalWidth;
  const heightScale = targetHeight / image.naturalHeight;

  context.save();
  context.filter = "blur(32px) brightness(0.68)";
  drawCentered(Math.max(widthScale, heightScale) * 1.08);
  context.restore();
  drawCentered(Math.min(widthScale, heightScale));

  return canvasToFile(canvas, `${baseName(file)}-fitted`, "image/jpeg");
}

export async function createCroppedImage({
  file,
  src,
  zoom,
  rect,
  frameWidth,
  frameHeight,
  targetWidth,
  targetHeight,
}: {
  file: File;
  src: string;
  zoom: number;
  rect: CropRect;
  frameWidth: number;
  frameHeight: number;
  targetWidth?: number;
  targetHeight?: number;
}) {
  const image = await loadImage(src);
  const scale =
    Math.min(frameWidth / image.width, frameHeight / image.height) * zoom;
  const imageLeft = (frameWidth - image.width * scale) / 2;
  const imageTop = (frameHeight - image.height * scale) / 2;
  const clamp = (value: number, min: number, max: number) =>
    Math.max(min, Math.min(max, value));

  const sourceX = clamp(
    ((rect.x / 100) * frameWidth - imageLeft) / scale,
    0,
    image.width,
  );
  const sourceY = clamp(
    ((rect.y / 100) * frameHeight - imageTop) / scale,
    0,
    image.height,
  );
  const sourceWidth = clamp(
    ((rect.width / 100) * frameWidth) / scale,
    1,
    image.width - sourceX,
  );
  const sourceHeight = clamp(
    ((rect.height / 100) * frameHeight) / scale,
    1,
    image.height - sourceY,
  );
  const outputWidth = targetWidth ?? Math.round(sourceWidth);
  const outputHeight = targetHeight ?? Math.round(sourceHeight);
  const { canvas, context } = createCanvas(outputWidth, outputHeight);

  context.drawImage(
    image,
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    0,
    0,
    outputWidth,
    outputHeight,
  );

  // PNG and WebP can be transparent, which JPEG would turn black.
  return canvasToFile(
    canvas,
    `${baseName(file)}-cropped`,
    file.type === "image/jpeg" ? "image/jpeg" : "image/png",
  );
}
