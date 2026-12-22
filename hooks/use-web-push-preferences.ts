"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { WebPushPreferences } from "@/types/web-push-types";

const endpoint = "/api/push/preferences";

async function request(
  method = "GET",
  update?: Partial<WebPushPreferences>,
): Promise<WebPushPreferences> {
  const res = await fetch(endpoint, {
    method,
    cache: "no-store",
    ...(update
      ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(update),
        }
      : {}),
  });
  const data = await res.json();
  if (!res.ok)
    throw new Error(data.error || "Could not load notification preferences");
  return data;
}

export function useWebPushPreferences(userId?: string) {
  const client = useQueryClient();
  const queryKey = ["web-push-preferences", userId];
  const query = useQuery({
    queryKey,
    queryFn: () => request(),
    enabled: Boolean(userId),
    staleTime: 0,
  });
  const mutation = useMutation({
    mutationFn: (value: Partial<WebPushPreferences>) => request("PATCH", value),
    onSuccess: (data) => client.setQueryData(queryKey, data),
  });
  return {
    prefs: query.data,
    error: query.error ?? mutation.error,
    pending: query.isPending || mutation.isPending,
    update: mutation.mutate,
  };
}
