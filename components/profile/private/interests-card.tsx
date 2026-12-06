"use client";
import { profileCardClass } from "@/lib/profile-styles";
import { useRouter } from "next/navigation";
import { profileOutlineButtonClass } from "@/lib/profile-styles";
import { Card } from "@/components/ui/card";
import { P, Span } from "@/components/marketing/Typography";
import type { InterestsCardProps } from "@/types/profile-types";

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

import { FieldError } from "@/components/ui/field-error";
import { cn } from "@/lib/utils";

export function InterestsCard({ profile }: InterestsCardProps) {
  const router = useRouter();
  const { user } = useAuth();
  const { profileMutation, isUpdating } = useProfile(user?.id);
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<string[]>(profile.interests ?? []);

  const toggle = (id: string) =>
    setSelected((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
    );

  const current = profile.interests ?? [];
  const startEditing = () => {
    setSelected(current);
    setEditing(true);
  };
  const save = () => {
    if (isUpdating) return;
    profileMutation.mutate(
      buildProfileFormData(profile, { interests: selected }),
      {
        onSuccess: () => {
          setEditing(false);
          router.refresh();
        },
      },
    );
  };

  return (
    <Card variant="surface" className={profileCardClass}>
      <FieldError message={profileMutation.error?.message} />
      <Eyebrow className="text-ink/45">Your interests</Eyebrow>

      {editing ? (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap gap-2">
            {interestOptions.map((option) => {
              const isSelected = selected.includes(option.id);
              return (
                <Button
                  variant="ghost"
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
                </Button>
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
              className={profileOutlineButtonClass}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : current.length > 0 ? (
        <>
          <div className="mt-4 flex flex-wrap gap-2">
            {current.map((id) => (
              <Span
                key={id}
                className="rounded-full border border-hairline bg-cream-muted px-3 py-1 text-xs font-medium text-ink"
              >
                {interestLabel(id)}
              </Span>
            ))}
          </div>
          <Button
            variant="ghost"
            type="button"
            onClick={startEditing}
            className="mt-4 text-sm font-medium text-azure hover:text-azure/80"
          >
            Change interests
          </Button>
        </>
      ) : (
        <div className="mt-4 space-y-3">
          <P className="md:text-sm text-sm text-ink/50">
            Pick the causes you care about so we can surface matching campaigns.
          </P>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={startEditing}
            className={profileOutlineButtonClass}
          >
            Add interests
          </Button>
        </div>
      )}
    </Card>
  );
}
