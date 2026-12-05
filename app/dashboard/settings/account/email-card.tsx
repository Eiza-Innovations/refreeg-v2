"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ChangeEmailModal } from "../change-email-modal";

interface EmailCardProps {
  email: string;
}

export function EmailCard({ email }: EmailCardProps) {
  const [emailModalOpen, setEmailModalOpen] = useState(false);

  return (
    <Card className="overflow-hidden rounded-2xl border border-hairline bg-white shadow-none">
      <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <p className="text-sm font-medium text-ink/55">Email</p>
          <p className="mt-1 break-all text-[15px] text-ink">{email}</p>
          <p className="mt-1 text-xs text-ink/45">
            A confirmation link to the new address is required before the change
            applies.
          </p>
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
