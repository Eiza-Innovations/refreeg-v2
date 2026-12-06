"use client";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
export function RemovePhotoDialog({
  isPending,
  onRemove,
}: {
  isPending: boolean;
  onRemove: () => void;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="ghost"
          type="button"
          disabled={isPending}
          className="text-sm font-medium text-ink/55 hover:text-rust disabled:opacity-60"
        >
          Remove
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove your profile photo?</AlertDialogTitle>
          <AlertDialogDescription>
            Your photo disappears from your profiles and the avatar menu.
            Listing causes needs a photo, so you would have to upload one before
            creating a campaign.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep photo</AlertDialogCancel>
          <AlertDialogAction
            onClick={onRemove}
            className="bg-rust text-rust-foreground hover:bg-rust/90"
          >
            Remove photo
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
