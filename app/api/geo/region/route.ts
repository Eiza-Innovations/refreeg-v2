import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Trust only the edge-managed CloudFront viewer country header so clients cannot spoof geo defaults.
const EDGE_COUNTRY_HEADER = "cloudfront-viewer-country";

export async function GET(request: Request) {
  const raw = request.headers.get(EDGE_COUNTRY_HEADER)?.trim().toUpperCase();
  const country =
    raw && raw !== "XX" && raw !== "T1" && /^[A-Z]{2}$/.test(raw) ? raw : null;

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
