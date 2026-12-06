"use client";
import { profileCardClass } from "@/lib/profile-styles";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Heading } from "@/components/marketing/Typography";
import { FieldError } from "@/components/ui/field-error";
import { AppearanceOption } from "./appearance-option";
import type {
  GivingAppearanceCardProps,
  AppearanceMode,
} from "@/types/profile-types";

import { useState } from "react";

import { useAuth } from "@/hooks/use-auth";
import { useProfile } from "@/hooks/use-profile";
import { buildProfileFormData } from "@/lib/profile-form-data";
import { deriveShortDisplayName } from "@/lib/users/display-name";

export function GivingAppearanceCard({ profile }: GivingAppearanceCardProps) {
  const router = useRouter();
  const { user } = useAuth();
  const { profileMutation, isUpdating } = useProfile(user?.id);
  const savedPreference: AppearanceMode =
    profile.donation_preference === "anonymous" ? "anonymous" : "named";
  const [appearance, setAppearance] = useState<AppearanceMode>(savedPreference);

  const namedLabel =
    profile.display_name?.trim() ||
    deriveShortDisplayName(profile.full_name, "") ||
    "Your name";

  const selectAppearance = (mode: AppearanceMode) => {
    if (mode === appearance || isUpdating) return;
    setAppearance(mode);
    profileMutation.mutate(
      buildProfileFormData(profile, { donation_preference: mode }),
      {
        onError: () => setAppearance(savedPreference),
        onSuccess: () => router.refresh(),
      },
    );
  };

  return (
    <Card variant="surface" className={profileCardClass}>
      <FieldError message={profileMutation.error?.message} />
      <Heading as="h2" size="card" className="text-base font-semibold text-ink">
        How you appear when you give
      </Heading>

      <div className="mt-4 space-y-3">
        <AppearanceOption
          selected={appearance === "named"}
          onSelect={() => void selectAppearance("named")}
          title={namedLabel}
          description="Your public display name"
          disabled={isUpdating}
        />
        <AppearanceOption
          selected={appearance === "anonymous"}
          onSelect={() => void selectAppearance("anonymous")}
          title="Anonymous"
          description="The recipient still gets a receipt, without your name"
          disabled={isUpdating}
        />
      </div>
    </Card>
  );
}
