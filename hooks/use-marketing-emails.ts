"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getMarketingEmails,
  setMarketingEmails,
} from "@/actions/users/email-preference-actions";
import { toast } from "@/hooks/use-toast";

const KEY = ["marketing-emails"];

/** The announcement-email opt-in, saved on the server (not in the browser). */
export function useMarketingEmails() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: KEY, queryFn: getMarketingEmails });
  const mutation = useMutation({
    mutationFn: setMarketingEmails,
    onSuccess: (result) => {
      if (!result.success) {
        toast({ title: result.error, variant: "destructive" });
      }
    },
    onError: (error) => toast({ title: error.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
  const result = query.data;
  return {
    enabled: mutation.isPending
      ? mutation.variables
      : result?.success
        ? result.data.enabled
        : false,
    isLoading: query.isLoading,
    setEnabled: (enabled: boolean) => mutation.mutate(enabled),
  };
}
