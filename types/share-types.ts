import type { Button } from "@/components/ui/button";
import type { sharePlatformOptions } from "@/lib/options/share.options";

export type ShareEntityType = "cause" | "petition";

export type SharePlatform = (typeof sharePlatformOptions)[number]["value"];

export type ShareModalProps = {
  url: string;
  title: string;
  entityId: string;
  entityType: ShareEntityType;
  triggerVariant?: React.ComponentProps<typeof Button>["variant"];
};

export type ShareCopy = {
  dialogTitle: string;
  dialogDescription: string;
  qrText: string;
  qrDownloadName: string;
  qrShareTitle: string;
  qrShareText: string;
};

export type ShareLinksPanelProps = {
  entityId: string;
  entityType: ShareEntityType;
  shareUrl: string;
  isLoading: boolean;
  error?: string;
};

export type ShareQrPanelProps = {
  qrUrl: string;
  copy: ShareCopy;
};
