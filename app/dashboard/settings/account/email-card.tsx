"use client";

import { P } from "@/components/marketing/Typography";
import type { EmailCardProps } from "@/types/profile-types";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ChangeEmailModal } from "../change-email-modal";

export function EmailCard({ email }: EmailCardProps) {
  const [emailModalOpen, setEmailModalOpen] = useState(false);

  return (
    <Card className="overflow-hidden rounded-2xl border border-hairline bg-white shadow-none">
      <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <P className="text-sm font-medium text-ink/55">Email</P>
          <P className="mt-1 break-all text-[15px] text-ink">{email}</P>
          <P className="mt-1 text-xs text-ink/45">
            A confirmation link to the new address is required before the change
            applies.
          </P>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0 rounded-lg border-ink/80 bg-white text-ink hover:bg-cream-muted"
          onClick={() => setEmailModalOpen(true)}
        >
          Change
        </Button>
      </CardContent>

      <ChangeEmailModal
        open={emailModalOpen}
        onOpenChange={setEmailModalOpen}
        currentEmail={email}
      />
    </Card>
  );
}
