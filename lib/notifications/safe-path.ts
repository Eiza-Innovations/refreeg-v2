import { appUrl } from "@/lib/app-url";

export function toSafeNotificationPath(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const base = new URL(appUrl());
    const url = new URL(value.trim(), base);
    if (
      url.origin !== base.origin &&
      !["https://refreeg.com", "https://www.refreeg.com"].includes(url.origin)
    )
      return null;
    if (url.username || url.password || url.pathname.startsWith("//"))
      return null;
    return url.pathname + url.search + url.hash;
  } catch {
    return null;
  }
}
