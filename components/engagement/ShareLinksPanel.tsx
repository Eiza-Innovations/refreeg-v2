"use client";

import { Link as LinkIcon, Share2 } from "lucide-react";
import { FaInstagram, FaLinkedin, FaTwitter, FaWhatsapp } from "react-icons/fa";
import { Lead, Span } from "@/components/marketing/Typography";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSharePlatform } from "@/hooks/use-share-platform";
import { sharePlatformOptions } from "@/lib/options/share.options";
import type { ShareLinksPanelProps } from "@/types/share-types";

// Each network's own brand colours, not part of our palette.
const platformStyles = {
  whatsapp: {
    Icon: FaWhatsapp,
    className: "bg-[#25D366] hover:bg-[#25D366]/90",
  },
  instagram: {
    Icon: FaInstagram,
    className:
      "bg-gradient-to-r from-[#833AB4] via-[#FD1D1D] to-[#FCB045] hover:opacity-90",
  },
  twitter: { Icon: FaTwitter, className: "bg-black hover:bg-black/90" },
  linkedin: {
    Icon: FaLinkedin,
    className: "bg-[#0077B5] hover:bg-[#0077B5]/90",
  },
};

export function ShareLinksPanel({
  entityId,
  entityType,
  shareUrl,
  isLoading,
  error,
}: ShareLinksPanelProps) {
  const platform = useSharePlatform(entityId, entityType, shareUrl);

  return (
    <div className="space-y-4">
      <div className="flex justify-center gap-6 py-2">
        {sharePlatformOptions.map(({ label, value }) => {
          const { Icon, className } = platformStyles[value];
          return (
            <Button
              key={value}
              variant="ghost"
              size="icon"
              aria-label={`Share on ${label}`}
              onClick={() => platform.shareTo(value)}
              className={`h-12 w-12 rounded-full ${className}`}
            >
              <Icon className="h-6 w-6 text-white" />
            </Button>
          );
        })}
      </div>
      <FieldError message={platform.error} />

      <div className="space-y-2">
        <Label htmlFor="share-link">Link</Label>
        <div className="flex items-center space-x-2">
          <Input
            id="share-link"
            value={isLoading ? "Generating…" : shareUrl}
            readOnly
            className="flex-1"
          />
          <Button
            type="button"
            variant="surface"
            size="sm"
            onClick={platform.copyLink}
            className="shrink-0"
            disabled={isLoading}
          >
            <LinkIcon className="mr-2 h-4 w-4" />
            Copy
          </Button>
        </div>
        <FieldError message={error} />
      </div>

      <div className="space-y-2">
        <Span className="text-sm font-medium">Share Message</Span>
        <div className="max-h-32 overflow-y-auto rounded-md bg-bone p-3">
          <Lead className="whitespace-pre-line text-sm text-ink/70 sm:text-sm md:text-sm">
            {platform.message}
          </Lead>
        </div>
        <Button
          type="button"
          variant="surface"
          size="sm"
          onClick={platform.copyMessage}
          className="w-full"
        >
          <Share2 className="mr-2 h-4 w-4" />
          Copy Message
        </Button>
      </div>
    </div>
  );
}
