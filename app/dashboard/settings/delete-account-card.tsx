"use client";

import { useState } from "react";
import { Info, Trash2 } from "lucide-react";
import { Span } from "@/components/marketing/Typography";
import { Button } from "@/components/ui/button";
import { CalloutBanner } from "@/components/ui/callout-banner";
import { DATA_RETENTION_POLICY } from "@/lib/config/retention";
import type { AccountEmailProps } from "@/types/settings-types";
import { SettingsCard } from "./components/settings-card";
import { DeleteAccountDialog } from "./delete-account-dialog";

export function DeleteAccountCard({ email }: AccountEmailProps) {
  const [open, setOpen] = useState(false);

  return (
    <SettingsCard
      destructive
      icon={Trash2}
      title="Close account"
      description="Permanently close your account and remove your sign-in details. This can't be undone."
    >
      <div className="space-y-4">
        <div>
          <Span className="block text-sm font-medium text-ink">
            What happens when you close your account
          </Span>
          <ul className="mt-2 list-inside list-disc space-y-1 font-montserrat text-sm text-ink/70">
            <li>
              We remove your profile details, saved bank details and device
              tokens.
            </li>
            <li>
              We remove verification records and request eligible AWS and Didit
              cleanup.
            </li>
            <li>
              We redact unfunded pages. Pages with financial history may remain
              visible.
            </li>
          </ul>
        </div>

        <CalloutBanner
          variant="neutral"
          icon={<Info className="mt-0.5 h-4 w-4 shrink-0 text-ink/60" />}
          title="We retain financial records"
          description={`We keep financial records for ${DATA_RETENTION_POLICY.FINANCIAL_RECORDS_RETENTION_YEARS} years for audits and tax purposes, subject to legal holds. Pause or close active campaigns that have raised funds before closing your account.`}
        />

        <Button variant="rust" onClick={() => setOpen(true)}>
          <Trash2 className="mr-2 h-4 w-4" />
          Delete account
        </Button>
      </div>
      <DeleteAccountDialog email={email} open={open} onOpenChange={setOpen} />
    </SettingsCard>
  );
}
