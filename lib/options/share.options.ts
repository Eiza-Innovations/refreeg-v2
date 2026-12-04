import type { Option } from "@/types/options";

export const shareTabOptions = [
  { label: "Share links", value: "share" },
  { label: "QR Code", value: "qr" },
] as const satisfies readonly Option[];

export const sharePlatformOptions = [
  { label: "WhatsApp", value: "whatsapp" },
  { label: "Instagram", value: "instagram" },
  { label: "X", value: "twitter" },
  { label: "LinkedIn", value: "linkedin" },
] as const satisfies readonly Option[];
