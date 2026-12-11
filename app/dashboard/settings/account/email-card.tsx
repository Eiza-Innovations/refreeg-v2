"use client";

import { useState } from "react";
import { Span } from "@/components/marketing/Typography";
import { Button } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/eyebrow";
import type { EmailCardProps } from "@/types/profile-types";
import { ChangeEmailModal } from "../change-email-modal";
import { SettingsCard } from "../components/settings-card";

export function EmailCard({ email }: EmailCardProps) {
  const [emailModalOpen, setEmailModalOpen] = useState(false);

  return (
    <SettingsCard>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <Eyebrow className="text-ink/45">Email</Eyebrow>
          <Span className="mt-1 block break-all text-base text-ink">
            {email}
          </Span>
          <Span className="mt-1 block text-xs text-ink/55">
            A confirmation link to the new address is required before the change
            applies.
          </Span>
        </div>
        <Button
          type="button"
          variant="surface"
          size="sm"
          className="shrink-0"
          onClick={() => setEmailModalOpen(true)}
        >
          Change
        </Button>
      </div>

      <ChangeEmailModal
        open={emailModalOpen}
        onOpenChange={setEmailModalOpen}
        currentEmail={email}
      />
    </SettingsCard>
  );
}
