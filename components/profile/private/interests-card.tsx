"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Icons } from "@/components/layout/Icons";
import { useAuth } from "@/hooks/use-auth";
import { useProfile } from "@/hooks/use-profile";
import { buildProfileFormData } from "@/lib/profile-form-data";
import {
  interestLabel,
  interestOptions,
} from "@/lib/causes/interest-categories";
import type { Profile } from "@/types";
import { cn } from "@/lib/utils";

interface InterestsCardProps {
  profile: Profile;
}

export function InterestsCard({ profile }: InterestsCardProps) {
  const { user } = useAuth();
  const { updateProfile, isUpdating } = useProfile(user?.id);
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<string[]>(profile.interests ?? []);

  const toggle = (id: string) =>
    setSelected((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
    );

  const save = async () => {
    try {
      await updateProfile(
        buildProfileFormData(profile, { interests: selected }),
      );
      setEditing(false);
    } catch {}
  };

  const current = profile.interests ?? [];

  return (
    <div className="rounded-2xl border border-hairline bg-white p-5 sm:p-6">
      <Eyebrow className="text-ink/45">Your interests</Eyebrow>

      {editing ? (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap gap-2">
            {interestOptions.map((option) => {
              const isSelected = selected.includes(option.id);
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => toggle(option.id)}
                  aria-pressed={isSelected}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                    isSelected
                      ? "border-ink bg-ink text-ink-foreground"
                      : "border-hairline bg-cream-muted text-ink hover:border-ink/30",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-3">
            <Button
              type="button"
              size="sm"
              onClick={() => void save()}
              disabled={isUpdating}
              className="h-9 rounded-lg bg-azure px-4 text-sm font-medium text-azure-foreground hover:bg-azure/90"
            >
              {isUpdating ? (
                <>
                  <Icons.spinner className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Saving
                </>
              ) : (
                "Save interests"
              )}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setSelected(current);
                setEditing(false);
              }}
              className="h-9 rounded-lg border-azure bg-white px-4 text-sm font-medium text-azure hover:bg-azure/5"
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : current.length > 0 ? (
        <>
          <div className="mt-4 flex flex-wrap gap-2">
            {current.map((id) => (
              <span
                key={id}
                className="rounded-full border border-hairline bg-cream-muted px-3 py-1 text-xs font-medium text-ink"
              >
                {interestLabel(id)}
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              setSelected(current);
              setEditing(true);
            }}
            className="mt-4 text-sm font-medium text-azure hover:text-azure/80"
          >
            Change interests
          </button>
        </>
      ) : (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-ink/50">
            Pick the causes you care about so we can surface matching campaigns.
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setSelected(current);
              setEditing(true);
            }}
            className="h-9 rounded-lg border-azure bg-white px-4 text-sm font-medium text-azure hover:bg-azure/5"
          >
            Add interests
          </Button>
        </div>
      )}
    </div>
  );
}
