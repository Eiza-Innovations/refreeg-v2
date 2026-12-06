"use client";

import { useMutation } from "@tanstack/react-query";
import { toast } from "@/hooks/use-toast";
import { platformShareUrl, shareMessage } from "@/lib/share/share-content";
import type { ShareEntityType, SharePlatform } from "@/types/share-types";

export function useSharePlatform(
  entityId: string,
  entityType: ShareEntityType,
  shareUrl: string,
) {
  const message = shareMessage(entityType, shareUrl);

  const copy = (text: string, title: string, description: string) => {
    navigator.clipboard.writeText(text);
    toast({ title, description });
  };

  const share = useMutation({
    mutationFn: async (platform: Exclude<SharePlatform, "instagram">) => {
      // Share counts exist for causes only.
      if (entityType === "cause") {
        const res = await fetch(`/api/causes/${entityId}/share`, {
          method: "POST",
        });
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(body?.error ?? "Could not record this share.");
        }
      }
      window.open(platformShareUrl(platform, message, shareUrl), "_blank");
    },
  });

  return {
    message,
    error: share.error?.message,
    copyLink: () => copy(shareUrl, "Copied!", "Link copied to clipboard."),
    copyMessage: () => copy(message, "Copied!", "Share message copied."),
    shareTo: (platform: SharePlatform) => {
      if (platform === "instagram") {
        copy(
          message,
          "Instagram",
          "Message copied! Paste it into Instagram manually.",
        );
      } else if (!share.isPending) {
        share.mutate(platform);
      }
    },
  };
}
