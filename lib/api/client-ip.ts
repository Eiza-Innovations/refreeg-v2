export function getClientIp(headers: Headers): string | null {
  // Prefer the rightmost X-Forwarded-For entry appended by trusted edge/ALB proxies
  // before trusting X-Real-IP, which a client can spoof when forwarded unmodified.
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const entries = forwarded
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean);
    if (entries.length > 0) return entries[entries.length - 1];
  }

  const realIp = headers.get("x-real-ip");
  if (realIp) return realIp.trim();

  return null;
}
