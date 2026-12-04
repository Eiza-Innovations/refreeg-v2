"use client";

import { CropEditor } from "@/components/media/CropEditor";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ImageCropDialogProps } from "@/types/image-crop-types";

export function ImageCropDialog({ session, ...props }: ImageCropDialogProps) {
  const { space, required, onCancel } = props;

  return (
    <Dialog
      open={Boolean(session)}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto bg-cream">
        <DialogHeader>
          <DialogTitle className="font-fraunces text-2xl font-medium text-ink">
            Crop Image
            {session && session.total > 1
              ? ` ${session.current} of ${session.total}`
              : ""}
          </DialogTitle>
          <DialogDescription>
            Adjust how your photo will look as the {space.label.toLowerCase()}
            {space.outputWidth && space.outputHeight
              ? `, with a recommended ${space.outputWidth} × ${space.outputHeight} px output.`
              : "."}
            {required &&
              " Keep the full photo to fill the edges with a blurred background."}
          </DialogDescription>
        </DialogHeader>
        {session && (
          <CropEditor key={session.current} session={session} {...props} />
        )}
      </DialogContent>
    </Dialog>
  );
}
