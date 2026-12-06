"use client";
import { Small } from "@/components/marketing/Typography";
import { cn } from "@/lib/utils";
import { profileCardClass } from "@/lib/profile-styles";
import { profileOutlineButtonClass } from "@/lib/profile-styles";
import { Card } from "@/components/ui/card";

import { optionLabel } from "@/lib/options/option-label";
import type { EditProfileFormProps } from "@/types/profile-types";

import { useEditProfileForm } from "@/hooks/use-edit-profile-form";

import { Button } from "@/components/ui/button";

import { FieldError } from "@/components/ui/field-error";
import { ProfileEditField } from "./profile-edit-field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Icons } from "@/components/layout/Icons";
import { Textarea } from "@/components/ui/textarea";

import {
  profileGenderOptions,
  accountTypeOptions,
} from "@/lib/options/profile.options";
import { MAX_BIO_LENGTH } from "@/lib/schemas/profile-update.schema";
import { ProfilePhotoEditor } from "./profile-photo-editor";

export function EditProfileForm({ profile }: EditProfileFormProps) {
  const {
    form,
    setFormFields,
    errors,
    usernameState,
    isDirty,
    isUpdating,
    profileMutation,
    handleSubmit,
    handleCancel,
  } = useEditProfileForm(profile);

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card
          variant="surface"
          className={cn(profileCardClass, "min-w-0 space-y-6 sm:px-8")}
        >
          <ProfilePhotoEditor profile={profile} />

          <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
            <ProfileEditField
              id="full_name"
              label="Full name"
              value={form.full_name}
              onChange={(value) => setFormFields("full_name", value)}
              error={errors.full_name}
            />

            <ProfileEditField
              id="display_name"
              label="Display name"
              value={form.display_name}
              onChange={(value) => setFormFields("display_name", value)}
              error={errors.display_name}
              placeholder="How you appear publicly"
              help="Shown publicly when you donate to campaigns or give toward wishlists."
            />

            <ProfileEditField
              id="username"
              label="Username"
              value={form.username}
              onChange={(value) => setFormFields("username", value)}
              error={errors.username}
              placeholder="yourname"
              help={
                usernameState === "checking"
                  ? "Checking availability…"
                  : usernameState === "taken"
                    ? "This username is already taken."
                    : usernameState === "available"
                      ? "This username is available."
                      : "Public profile link: refreeg.com/yourname"
              }
            />

            <ProfileEditField
              id="phone"
              label="Phone"
              value={form.phone}
              onChange={(value) => setFormFields("phone", value)}
              error={errors.phone}
              placeholder="08012345678"
            />

            <ProfileEditField
              id="location"
              label="Location"
              value={form.location}
              onChange={(value) => setFormFields("location", value)}
              error={errors.location}
              placeholder="Yaba, Lagos"
            />

            <div className="space-y-2">
              <Label>Account type</Label>
              <div className="flex h-11 items-center rounded-lg border border-hairline bg-cream-muted px-3 text-[15px] text-ink">
                {optionLabel(
                  accountTypeOptions,
                  profile.account_type ?? "individual",
                )}
              </div>
              <Small className="block text-xs leading-5 text-ink/50">
                Set when your account was created.
              </Small>
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label>Gender · optional</Label>
              <RadioGroup
                value={form.gender}
                onValueChange={(value) => setFormFields("gender", value)}
                className="flex flex-wrap gap-4"
                aria-label="Gender"
              >
                {profileGenderOptions.map((option) => (
                  <Label
                    key={option.value}
                    className="flex items-center gap-2"
                    htmlFor={`gender-${option.value}`}
                  >
                    <RadioGroupItem
                      id={`gender-${option.value}`}
                      value={option.value}
                    />
                    {option.label}
                  </Label>
                ))}
              </RadioGroup>
              <FieldError message={errors.gender} />
            </div>
          </div>
        </Card>

        <div className="min-w-0 space-y-4">
          <Card variant="surface" className={profileCardClass}>
            <Label htmlFor="bio">Bio · optional</Label>
            <Textarea
              id="bio"
              value={form.bio}
              onChange={(e) => {
                setFormFields("bio", e.target.value);
              }}
              rows={5}
              placeholder="A little about you"
              className="mt-3 rounded-xl border-hairline bg-white text-ink focus-visible:border-azure focus-visible:ring-azure/30"
            />
            <Small className="block mt-2 text-xs text-ink/50">
              {form.bio.length} of {MAX_BIO_LENGTH} characters
            </Small>
            <FieldError message={errors.bio} />
          </Card>
        </div>
      </div>

      <FieldError message={profileMutation.error?.message} />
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
          className={profileOutlineButtonClass}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
