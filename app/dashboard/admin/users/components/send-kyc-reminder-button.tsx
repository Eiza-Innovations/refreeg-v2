"use client";

import { Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSendKycReminders } from "@/hooks/use-admin-user-tools";

export function SendKycReminderButton() {
  const reminders = useSendKycReminders();

  return (
    <Button
      onClick={() => reminders.mutate()}
      disabled={reminders.isPending}
      variant="surface"
      size="sm"
      className="gap-2"
    >
      <Mail className="h-4 w-4" />
      {reminders.isPending ? "Sending..." : "Send KYC Reminders"}
    </Button>
  );
}
