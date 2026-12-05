"use client";

import { useRef } from "react";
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
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Icons } from "@/components/layout/Icons";
import { useAuth } from "@/hooks/use-auth";
import { useProfile } from "@/hooks/use-profile";
import { compressImage } from "@/utils/image-compression";
import { ImageCropDialog } from "@/components/media/ImageCropDialog";
import { useImageCrop } from "@/hooks/use-image-crop";
import { imageSpaces } from "@/lib/media/image-spaces";
import { getMediaUrl } from "@/lib/s3/media";
import { buildProfileFormData } from "@/lib/profile-form-data";
import { initialsOf } from "@/components/profile/profile-display";
import type { Profile } from "@/types";

interface ProfilePhotoEditorProps {
  profile: Profile;
}

export function ProfilePhotoEditor({ profile }: ProfilePhotoEditorProps) {
  const { user } = useAuth();
  const { updateProfile, updateProfilePhoto, isUploading } = useProfile(
    user?.id,
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  const uploadPhoto = async (file: File) => {
    let uploadFile = file;
    try {
      uploadFile = await compressImage(file, 800, 0.7);
    } catch (error) {
      console.error("Compression failed, uploading original:", error);
    }

    try {
      await updateProfilePhoto(uploadFile);
    } catch {}
  };

  const photoCrop = useImageCrop({
    onComplete: ([file]) => void uploadPhoto(file),
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) void photoCrop.cropFiles([file]);
  };

  const removePhoto = async () => {
    try {
      await updateProfile(
        buildProfileFormData(profile, { profile_photo: null }),
      );
    } catch {}
  };

  const photoUrl = getMediaUrl(profile.profile_photo) || "";

  return (
    <div className="flex flex-wrap items-center gap-4">
      <Avatar className="h-16 w-16 border border-hairline sm:h-20 sm:w-20">
        <AvatarImage src={photoUrl} alt={profile.full_name || "Your profile"} />
        <AvatarFallback className="bg-forest text-xl font-semibold text-lime">
          {initialsOf(profile.full_name || "U")}
        </AvatarFallback>
      </Avatar>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-4">
          <input
            type="file"
            ref={fileInputRef}
            className="hidden"
            accept="image/*"
            onChange={handleFileChange}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="text-sm font-semibold text-azure hover:text-azure/80 disabled:opacity-60"
          >
            {isUploading ? (
              <span className="flex items-center gap-1.5">
                <Icons.spinner className="h-4 w-4 animate-spin" />
                Uploading…
              </span>
            ) : profile.profile_photo ? (
              "Upload a new photo"
            ) : (
              "Upload a photo"
            )}
          </button>
          {profile.profile_photo ? (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <button
                  type="button"
                  disabled={isUploading}
                  className="text-sm font-medium text-ink/55 hover:text-rust disabled:opacity-60"
                >
                  Remove
                </button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>
                    Remove your profile photo?
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    Your photo disappears from your profiles and the avatar
                    menu. Listing causes needs a photo, so you would have to
                    upload one before creating a campaign.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Keep photo</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => void removePhoto()}
                    className="bg-rust text-rust-foreground hover:bg-rust/90"
                  >
                    Remove photo
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          ) : null}
        </div>
        <p className="text-xs text-ink/45">Photo changes save right away.</p>
      </div>

      <ImageCropDialog {...photoCrop.dialogProps} space={imageSpaces.avatar} />
    </div>
  );
}
