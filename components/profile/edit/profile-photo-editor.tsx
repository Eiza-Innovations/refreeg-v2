"use client";
import { Small } from "@/components/marketing/Typography";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Span } from "@/components/marketing/Typography";
import type { ProfilePhotoEditorProps } from "@/types/profile-types";

import { RemovePhotoDialog } from "./remove-photo-dialog";
import { FieldError } from "@/components/ui/field-error";
import { useRef } from "react";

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

export function ProfilePhotoEditor({ profile }: ProfilePhotoEditorProps) {
  const router = useRouter();
  const { user } = useAuth();
  const { profileMutation, photoMutation, isUploading, isUpdating } =
    useProfile(user?.id);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const uploadPhoto = async (file: File) => {
    let uploadFile = file;
    try {
      uploadFile = await compressImage(file, 800, 0.7);
    } catch (error) {
      console.error("Compression failed, uploading original:", error);
    }

    photoMutation.mutate(uploadFile, { onSuccess: () => router.refresh() });
  };

  const photoCrop = useImageCrop({
    onComplete: ([file]) => void uploadPhoto(file),
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) void photoCrop.cropFiles([file]);
  };

  const removePhoto = () => {
    if (isUpdating) return;
    profileMutation.mutate(
      buildProfileFormData(profile, { profile_photo: null }),
      { onSuccess: () => router.refresh() },
    );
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
          <Button
            variant="ghost"
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="text-sm font-semibold text-azure hover:text-azure/80 disabled:opacity-60"
          >
            {isUploading ? (
              <Span className="flex items-center gap-1.5">
                <Icons.spinner className="h-4 w-4 animate-spin" />
                Uploading…
              </Span>
            ) : profile.profile_photo ? (
              "Upload a new photo"
            ) : (
              "Upload a photo"
            )}
          </Button>
          {profile.profile_photo ? (
            <RemovePhotoDialog
              isPending={isUploading || isUpdating}
              onRemove={removePhoto}
            />
          ) : null}
        </div>
        <Small className="block text-xs text-ink/45">
          Photo changes save right away.
        </Small>
      </div>

      <FieldError
        message={profileMutation.error?.message || photoMutation.error?.message}
      />
      <ImageCropDialog {...photoCrop.dialogProps} space={imageSpaces.avatar} />
    </div>
  );
}
