"use client";

import { useState } from "react";
import { QrCode, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/use-auth";
import { useProfile } from "@/hooks/use-profile";
import { useShortLink } from "@/hooks/use-short-link";
import { shareTabOptions } from "@/lib/options/share.options";
import { donateUrl, referralUrl, shareCopy } from "@/lib/share/share-content";
import type { ShareModalProps } from "@/types/share-types";
import { ShareLinksPanel } from "./ShareLinksPanel";
import { ShareQrPanel } from "./ShareQrPanel";

const tabIcons = { share: Share2, qr: QrCode };

export function ShareModal({
  url,
  title,
  entityId,
  entityType,
  triggerVariant = "outline",
}: ShareModalProps) {
  const { user } = useAuth();
  const { profile } = useProfile(user?.id);
  const [open, setOpen] = useState(false);

  const isCause = entityType === "cause";
  const refCode = profile?.referral_code || profile?.username || user?.id;
  const longUrl = isCause ? referralUrl(url, refCode) : url;
  // Causes share the full referral link; only petitions use a short one.
  const shortLink = useShortLink(entityId, open && !isCause && !!user);
  const copy = shareCopy(entityType, entityId, title);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant={triggerVariant}
          size="sm"
          className="flex items-center gap-2"
        >
          <Share2 className="h-4 w-4" />
          Share
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{copy.dialogTitle}</DialogTitle>
          <DialogDescription>{copy.dialogDescription}</DialogDescription>
        </DialogHeader>

        <Tabs defaultValue={shareTabOptions[0].value} className="space-y-4">
          <TabsList variant="pill" className="flex w-full">
            {shareTabOptions.map(({ label, value }) => {
              const Icon = tabIcons[value];
              return (
                <TabsTrigger
                  key={value}
                  value={value}
                  variant="pill"
                  className="flex-1 gap-2 text-xs font-semibold"
                >
                  <Icon className="h-3.5 w-3.5" /> {label}
                </TabsTrigger>
              );
            })}
          </TabsList>
          <TabsContent value="share">
            <ShareLinksPanel
              entityId={entityId}
              entityType={entityType}
              shareUrl={shortLink.shortUrl ?? longUrl}
              isLoading={shortLink.isLoading}
              error={shortLink.error}
            />
          </TabsContent>
          <TabsContent value="qr">
            <ShareQrPanel
              qrUrl={isCause ? referralUrl(donateUrl(url), refCode) : url}
              copy={copy}
            />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
