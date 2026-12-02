import type { GeoRegionResponse } from "@/types/payment-types";

export function detectInternationalTimezoneFallback(): boolean {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone !== "Africa/Lagos";
  } catch {
    return false;
  }
}

export async function fetchGeoRegion(): Promise<GeoRegionResponse | null> {
  const res = await fetch("/api/geo/region");
  if (!res.ok) return null;
  return (await res.json()) as GeoRegionResponse;
}
