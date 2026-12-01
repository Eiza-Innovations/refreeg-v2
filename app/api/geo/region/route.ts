import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const GEO_COUNTRY_HEADERS = [
  "cloudfront-viewer-country",
  "cf-ipcountry",
  "x-country-code",
] as const;

export async function GET(request: Request) {
  let country: string | null = null;

  for (const header of GEO_COUNTRY_HEADERS) {
    const raw = request.headers.get(header)?.trim().toUpperCase();
    if (raw && raw !== "XX" && raw !== "T1" && /^[A-Z]{2}$/.test(raw)) {
      country = raw;
      break;
    }
  }

  return NextResponse.json(
    {
      country,
      isInternational: country === null ? null : country !== "NG",
    },
    {
      headers: {
        "Cache-Control": "private, no-store",
      },
    },
  );
}
