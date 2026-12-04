"use client";

import { useRef } from "react";
import { Download, Share2 } from "lucide-react";
import QRCode from "react-qr-code";
import { Lead } from "@/components/marketing/Typography";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { svgToPng } from "@/lib/share/qr-image";
import type { ShareQrPanelProps } from "@/types/share-types";

// The ink token as a literal: a downloaded SVG cannot read CSS variables.
const QR_INK = "hsl(148, 32%, 8%)";

export function ShareQrPanel({ qrUrl, copy }: ShareQrPanelProps) {
  const qrRef = useRef<HTMLDivElement>(null);

  const renderPng = async () => {
    const svg = qrRef.current?.querySelector("svg");
    return svg ? svgToPng(svg) : null;
  };

  const download = async () => {
    const blob = await renderPng();
    if (!blob) return;
    const anchor = document.createElement("a");
    anchor.href = URL.createObjectURL(blob);
    anchor.download = copy.qrDownloadName;
    anchor.click();
    URL.revokeObjectURL(anchor.href);
  };

  const share = async () => {
    const blob = await renderPng();
    if (!blob) return;
    try {
      const file = new File([blob], copy.qrDownloadName, { type: "image/png" });
      await navigator.share({
        title: copy.qrShareTitle,
        text: copy.qrShareText,
        url: qrUrl,
        files: [file],
      });
    } catch {
      navigator.clipboard.writeText(qrUrl);
      toast({ title: "Copied!", description: "Link copied to clipboard." });
    }
  };

  return (
    <div className="space-y-4">
      <Lead className="text-center text-xs text-ink/60 sm:text-xs md:text-xs">
        {copy.qrText}
      </Lead>

      <div
        ref={qrRef}
        className="flex items-center justify-center rounded-2xl border border-hairline bg-white p-5"
      >
        <QRCode
          value={qrUrl}
          size={220}
          bgColor="white"
          fgColor={QR_INK}
          level="M"
        />
      </div>

      <Lead className="break-all text-center text-xs text-ink/50 sm:text-xs md:text-xs">
        {qrUrl}
      </Lead>

      <div className="flex gap-2">
        <Button
          type="button"
          variant="surface"
          className="flex-1"
          onClick={download}
        >
          <Download className="mr-2 h-4 w-4" />
          Download PNG
        </Button>
        <Button type="button" variant="ink" className="flex-1" onClick={share}>
          <Share2 className="mr-2 h-4 w-4" />
          Share QR
        </Button>
      </div>
    </div>
  );
}
