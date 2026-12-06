"use client";

import type { ProfileUpdateFields } from "@/lib/schemas/profile-update.schema";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { useAuth } from "@/hooks/use-auth";
import { useProfile } from "@/hooks/use-profile";
import { useValidator } from "@/hooks/use-validator";
import { useUsernameAvailability } from "@/hooks/use-username-availability";
import { initialFields, toProfileOverrides } from "@/lib/users/profile-edit";
import { buildProfileFormData } from "@/lib/profile-form-data";

import { profileUpdateSchema } from "@/lib/schemas/profile-update.schema";

import type { Profile } from "@/types";
export function useEditProfileForm(profile: Profile) {
  const router = useRouter();
  const { user } = useAuth();
  const { profileMutation, isUpdating } = useProfile(user?.id);
  const initial = initialFields(profile);
  const [form, setForm] = useState<ProfileUpdateFields>(initial);
  const { errors, validate, clearError } = useValidator({
    store: form,
    schema: profileUpdateSchema,
  });

  const setFormFields = <K extends keyof ProfileUpdateFields>(
    key: K,
    value: ProfileUpdateFields[K],
  ) => {
    setForm((current) => ({ ...current, [key]: value }));
    clearError(key);
  };

  const usernameChanged = form.username !== initial.username;
  const usernameState = useUsernameAvailability(
    usernameChanged ? form.username : "",
    user?.id,
  );

  const isDirty = Object.keys(toProfileOverrides(initial, form)).length > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    if (isUpdating || usernameState === "taken" || usernameState === "checking")
      return;
    profileMutation.mutate(
      buildProfileFormData(profile, toProfileOverrides(initial, form)),
      {
        onSuccess: () => {
          router.push("/dashboard/profile");
          router.refresh();
        },
      },
    );
  };
  const handleCancel = () => router.push("/dashboard/profile");

  return {
    form,
    setFormFields,
    errors,
    clearError,
    usernameState,
    isDirty,
    isUpdating,
    profileMutation,
    handleSubmit,
    handleCancel,
  };
}
