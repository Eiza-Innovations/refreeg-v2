"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useProfile } from "@/hooks/use-profile";
import { buildProfileFormData } from "@/lib/profile-form-data";
import { deriveShortDisplayName } from "@/lib/users/display-name";
import type { Profile } from "@/types";
import { cn } from "@/lib/utils";

type AppearanceMode = "named" | "anonymous";

interface GivingAppearanceCardProps {
  profile: Profile;
}

function AppearanceOption({
  selected,
  onSelect,
  title,
  description,
  disabled,
}: {
  selected: boolean;
  onSelect: () => void;
  title: string;
  description: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      className={cn(
        "flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition-colors disabled:opacity-60",
        selected
          ? "border-azure bg-white"
          : "border-hairline bg-white hover:border-ink/25",
      )}
    >
      <div>
        <p className="text-sm font-semibold text-ink">{title}</p>
        <p className="mt-0.5 text-xs text-ink/55">{description}</p>
      </div>
      <span
        className={cn(
          "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2",
          selected
            ? "border-azure bg-azure text-azure-foreground"
            : "border-hairline bg-transparent",
        )}
      >
        {selected ? <Check className="h-3.5 w-3.5" /> : null}
      </span>
    </button>
  );
}

export function GivingAppearanceCard({ profile }: GivingAppearanceCardProps) {
  const { user } = useAuth();
  const { updateProfile, isUpdating } = useProfile(user?.id);
  const savedPreference: AppearanceMode =
    profile.donation_preference === "anonymous" ? "anonymous" : "named";
  const [appearance, setAppearance] = useState<AppearanceMode>(savedPreference);

  const namedLabel =
    profile.display_name?.trim() ||
    deriveShortDisplayName(profile.full_name, "") ||
    "Your name";

  const selectAppearance = async (mode: AppearanceMode) => {
    if (mode === appearance || isUpdating) return;
    setAppearance(mode);
    try {
      await updateProfile(
        buildProfileFormData(profile, { donation_preference: mode }),
      );
    } catch {
      setAppearance(savedPreference);
    }
  };

  return (
    <div className="rounded-2xl border border-hairline bg-white p-5 sm:p-6">
      <h2 className="text-base font-semibold text-ink">
        How you appear when you give
      </h2>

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
    </div>
  );
}
