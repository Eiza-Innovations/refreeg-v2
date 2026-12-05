"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/eyebrow";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Icons } from "@/components/layout/Icons";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/use-auth";
import { useProfile } from "@/hooks/use-profile";
import { useValidator } from "@/hooks/use-validator";
import { checkUsernameAvailability } from "@/actions/users/profile-actions";
import { buildProfileFormData } from "@/lib/profile-form-data";
import { deriveShortDisplayName } from "@/lib/users/display-name";
import { genderOptions, accountTypeLabel } from "@/lib/options/profile.options";
import {
  MAX_BIO_LENGTH,
  profileUpdateSchema,
  usernameSafePattern,
} from "@/lib/schemas/profile-update.schema";
import { ProfilePhotoEditor } from "./profile-photo-editor";
import type { Profile, ProfileFormData } from "@/types";
import { cn } from "@/lib/utils";

type EditableFields = {
  full_name: string;
  display_name: string;
  username: string;
  phone: string;
  location: string;
  gender: string;
  bio: string;
};

interface EditProfileFormProps {
  profile: Profile;
}

function initialFields(profile: Profile): EditableFields {
  return {
    full_name: profile.full_name ?? "",
    display_name:
      profile.display_name || deriveShortDisplayName(profile.full_name, ""),
    username: profile.username ?? "",
    phone: profile.phone ?? "",
    location: profile.location ?? "",
    gender: profile.gender ?? "",
    bio: profile.bio ?? "",
  };
}

function toProfileOverrides(
  initial: EditableFields,
  current: EditableFields,
): Partial<ProfileFormData> {
  const overrides: Partial<ProfileFormData> = {};
  if (current.full_name !== initial.full_name) {
    overrides.name = current.full_name;
  }
  if (current.display_name !== initial.display_name) {
    overrides.display_name = current.display_name;
  }
  if (current.username !== initial.username && current.username !== "") {
    overrides.username = current.username;
  }
  if (current.phone !== initial.phone) {
    overrides.phone = current.phone;
  }
  if (current.location !== initial.location) {
    overrides.location = current.location;
  }
  if (current.gender !== initial.gender) {
    overrides.gender = current.gender;
  }
  if (current.bio !== initial.bio) {
    overrides.bio = current.bio;
  }
  return overrides;
}

export function EditProfileForm({ profile }: EditProfileFormProps) {
  const router = useRouter();
  const { user } = useAuth();
  const { updateProfile, isUpdating } = useProfile(user?.id);
  const initial = initialFields(profile);
  const [form, setForm] = useState<EditableFields>(initial);
  const [usernameState, setUsernameState] = useState<
    "idle" | "checking" | "available" | "taken"
  >("idle");

  const { errors, validate, clearError } = useValidator({
    store: form,
    schema: profileUpdateSchema,
  });

  const setFields = <K extends keyof EditableFields>(
    key: K,
    value: EditableFields[K],
  ) => setForm((current) => ({ ...current, [key]: value }));

  const usernameChanged = form.username !== initial.username;
  const usernamePlausible =
    form.username === "" ||
    (form.username.length >= 3 && usernameSafePattern.test(form.username));

  useEffect(() => {
    if (!usernameChanged || !usernamePlausible) {
      setUsernameState("idle");
      return;
    }
    if (form.username === "") {
      setUsernameState("available");
      return;
    }
    setUsernameState("checking");
    const timer = setTimeout(async () => {
      const available = await checkUsernameAvailability(
        form.username,
        user?.id,
      );
      setUsernameState(available ? "available" : "taken");
    }, 500);
    return () => clearTimeout(timer);
  }, [form.username, usernameChanged, usernamePlausible, user?.id]);

  const isDirty = Object.keys(toProfileOverrides(initial, form)).length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUpdating) return;
    if (!validate()) return;
    if (usernameState === "taken") return;
    if (usernameChanged && usernameState === "checking") return;

    try {
      await updateProfile(
        buildProfileFormData(profile, toProfileOverrides(initial, form)),
      );
      router.push("/dashboard/profile");
    } catch {}
  };

  const handleCancel = () => router.push("/dashboard/profile");

  const genderChoices = [
    ...genderOptions.map((option) => ({
      label: option.label,
      value: option.value,
    })),
    { label: "Prefer not to say", value: "" },
  ];

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6 rounded-2xl border border-hairline bg-white p-5 sm:p-6 sm:px-8">
          <ProfilePhotoEditor profile={profile} />

          <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Eyebrow className="text-ink/45">Full name</Eyebrow>
              <Input
                id="full_name"
                value={form.full_name}
                onChange={(e) => {
                  setFields("full_name", e.target.value);
                  if (errors.full_name) clearError("full_name");
                }}
                className="h-11 rounded-lg border-hairline bg-white text-ink focus-visible:border-azure focus-visible:ring-azure/30"
              />
              <FieldError message={errors.full_name} />
            </div>

            <div className="space-y-2">
              <Eyebrow className="text-ink/45">Display name</Eyebrow>
              <Input
                id="display_name"
                value={form.display_name}
                onChange={(e) => {
                  setFields("display_name", e.target.value);
                  if (errors.display_name) clearError("display_name");
                }}
                placeholder="How you appear publicly"
                className="h-11 rounded-lg border-hairline bg-white text-ink focus-visible:border-azure focus-visible:ring-azure/30"
              />
              <p className="text-xs leading-5 text-ink/50">
                Shown publicly when you donate to campaigns or give toward
                wishlists.
              </p>
              <FieldError message={errors.display_name} />
            </div>

            <div className="space-y-2">
              <Eyebrow className="text-ink/45">Username</Eyebrow>
              <Input
                id="username"
                value={form.username}
                onChange={(e) => {
                  setFields("username", e.target.value);
                  if (errors.username) clearError("username");
                }}
                placeholder="yourname"
                className="h-11 rounded-lg border-hairline bg-white text-ink focus-visible:border-azure focus-visible:ring-azure/30"
              />
              <p className="text-xs leading-5 text-ink/50">
                {usernameState === "checking" && usernameChanged
                  ? "Checking availability…"
                  : usernameState === "taken"
                    ? "This username is already taken."
                    : usernameState === "available" && usernameChanged
                      ? "This username is available."
                      : "Public profile link: refreeg.com/yourname"}
              </p>
              <FieldError message={errors.username} />
            </div>

            <div className="space-y-2">
              <Eyebrow className="text-ink/45">Phone</Eyebrow>
              <Input
                id="phone"
                value={form.phone}
                onChange={(e) => {
                  setFields("phone", e.target.value);
                  if (errors.phone) clearError("phone");
                }}
                placeholder="08012345678"
                className="h-11 rounded-lg border-hairline bg-white text-ink focus-visible:border-azure focus-visible:ring-azure/30"
              />
              <FieldError message={errors.phone} />
            </div>

            <div className="space-y-2">
              <Eyebrow className="text-ink/45">Location</Eyebrow>
              <Input
                id="location"
                value={form.location}
                onChange={(e) => {
                  setFields("location", e.target.value);
                  if (errors.location) clearError("location");
                }}
                placeholder="Yaba, Lagos"
                className="h-11 rounded-lg border-hairline bg-white text-ink focus-visible:border-azure focus-visible:ring-azure/30"
              />
              <FieldError message={errors.location} />
            </div>

            <div className="space-y-2">
              <Eyebrow className="text-ink/45">Account type</Eyebrow>
              <div className="flex h-11 items-center rounded-lg border border-hairline bg-cream-muted px-3 text-[15px] text-ink">
                {accountTypeLabel(profile.account_type)}
              </div>
              <p className="text-xs leading-5 text-ink/50">
                Set when your account was created.
              </p>
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Eyebrow className="text-ink/45">Gender · optional</Eyebrow>
              <div
                className="flex flex-wrap gap-2"
                role="radiogroup"
                aria-label="Gender"
              >
                {genderChoices.map((option) => {
                  const isSelected = form.gender === option.value;
                  return (
                    <button
                      key={option.label}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => setFields("gender", option.value)}
                      className={cn(
                        "rounded-full px-4 py-2 text-sm font-medium transition-colors",
                        isSelected
                          ? "bg-ink text-ink-foreground"
                          : "border border-hairline bg-white text-ink hover:border-ink/30",
                      )}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
              <FieldError message={errors.gender} />
            </div>
          </div>
        </div>

        <div className="min-w-0 space-y-4">
          <div className="rounded-2xl border border-hairline bg-white p-5 sm:p-6">
            <Eyebrow className="text-ink/45">Bio · optional</Eyebrow>
            <Textarea
              id="bio"
              value={form.bio}
              onChange={(e) => {
                setFields("bio", e.target.value);
                if (errors.bio) clearError("bio");
              }}
              rows={5}
              placeholder="A little about you"
              className="mt-3 rounded-xl border-hairline bg-white text-ink focus-visible:border-azure focus-visible:ring-azure/30"
            />
            <p className="mt-2 text-xs text-ink/50">
              {form.bio.length} of {MAX_BIO_LENGTH} characters
            </p>
            <FieldError message={errors.bio} />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          disabled={isUpdating || !isDirty || usernameState === "taken"}
          className="h-11 rounded-lg bg-azure px-5 text-[15px] font-medium text-azure-foreground hover:bg-azure/90"
        >
          {isUpdating ? (
            <>
              <Icons.spinner className="mr-2 h-4 w-4 animate-spin" />
              Saving…
            </>
          ) : (
            "Save changes"
          )}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={handleCancel}
          disabled={isUpdating}
          className="h-11 rounded-lg border-azure bg-white px-5 text-[15px] font-medium text-azure hover:bg-azure/5"
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
