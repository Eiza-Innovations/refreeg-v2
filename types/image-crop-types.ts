export type CropRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** Where an uploaded image ends up, so the crop and preview match it. */
export type ImageSpace = {
  label: string;
  aspect: number;
  previewClass: string;
  outputWidth?: number;
  outputHeight?: number;
};

export type CropSession = {
  file: File;
  src: string;
  imageAspect: number;
  current: number;
  total: number;
};

export type CropBatch = {
  files: File[];
  imageIndexes: number[];
  position: number;
  results: File[];
};

export type UseImageCropOptions = {
  onComplete: (files: File[]) => void;
  /** Removes the "Use Original" bypass and offers a full-photo fit instead. */
  required?: boolean;
};

export type ImageCropDialogProps = {
  session: CropSession | null;
  space: ImageSpace;
  required?: boolean;
  onApply: (file: File) => void | Promise<void>;
  onCancel: () => void;
};

export type CropEditorProps = Omit<ImageCropDialogProps, "session"> & {
  session: CropSession;
};

export type CropViewProps = {
  src: string;
  zoom: number;
  rect: CropRect;
  aspect: number;
};

export type CropImageLayerProps = {
  src: string;
  zoom: number;
  alt: string;
};

export type CropFrameProps = CropViewProps & {
  frameRef: React.RefObject<HTMLDivElement | null>;
  bounds: CropRect;
  onMove: (rect: CropRect) => void;
};

export type CropPreviewProps = CropViewProps & {
  space: ImageSpace;
};
