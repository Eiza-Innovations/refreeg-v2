"use client";

import { useMutation } from "@tanstack/react-query";
import { exportUsersToCSV } from "@/actions/admin/admin-user-actions";
import { sendKycReminderToUnverifiedUsers } from "@/actions/users/kyc-actions";
import { toast } from "@/hooks/use-toast";

function downloadFile(contents: string, filename: string) {
  const url = URL.createObjectURL(
    new Blob([contents], { type: "text/csv;charset=utf-8;" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/** Downloads every active user as CSV; shows the action's error if it fails. */
export function useExportUsersCsv() {
  return useMutation({
    mutationFn: exportUsersToCSV,
    onSuccess: ({ csv, error }) => {
      if (error) {
        toast({
          title: "Export failed",
          description: error,
          variant: "destructive",
        });
        return;
      }
      downloadFile(
        csv,
        `active-users-${new Date().toISOString().split("T")[0]}.csv`,
      );
      toast({ title: "Active users exported to CSV" });
    },
    onError: (error) =>
      toast({
        title: "Export failed",
        description: error.message,
        variant: "destructive",
      }),
  });
}

/** Emails a KYC reminder to every unverified user and reports the counts. */
export function useSendKycReminders() {
  return useMutation({
    mutationFn: sendKycReminderToUnverifiedUsers,
    onSuccess: ({ sent, skipped, failed, error }) => {
      if (error) {
        toast({
          title: "Reminders not sent",
          description: error,
          variant: "destructive",
        });
        return;
      }
      const parts = [
        `Sent ${sent} reminder${sent === 1 ? "" : "s"}`,
        skipped > 0 && `${skipped} skipped (already in KYC)`,
        failed > 0 && `${failed} failed`,
      ];
      toast({
        title: "KYC reminders sent",
        description: `${parts.filter(Boolean).join(", ")}.`,
      });
    },
    onError: (error) =>
      toast({
        title: "Reminders not sent",
        description: error.message,
        variant: "destructive",
      }),
  });
}
