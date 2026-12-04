import { NextRequest, NextResponse } from "next/server";
import { searchDiscover } from "@/actions/causes/discover-actions";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import {
  DISCOVER_EMPTY_SEARCH,
  DISCOVER_SEARCH_MAX_LENGTH,
} from "@/lib/causes/discover-constants";

/**
 * GET /api/search?q=…
 *
 * A thin, cache-free HTTP endpoint for the inline search panel. It exists
 * so the hook can abort in-flight requests (fetch + AbortController) —
 * something a server action can't do. Search results are per-keystroke and
 * only shown while the user is actively typing, so nothing is cached:
 * responses are marked no-store and the endpoint stays lean.
 */

export async function GET(request: NextRequest) {
  // Open to signed-out visitors and runs several queries per call.
  const rateLimited = enforceRateLimit(request, {
    namespace: "discover-search",
    limit: 120,
    windowMs: 60_000,
  });
  if (rateLimited) return rateLimited;

  const q = (request.nextUrl.searchParams.get("q") ?? "")
    .trim()
    .slice(0, DISCOVER_SEARCH_MAX_LENGTH);

  if (!q) {
    return NextResponse.json(DISCOVER_EMPTY_SEARCH, {
      headers: { "Cache-Control": "no-store" },
    });
  }

  try {
    const data = await searchDiscover(q);
    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json({ error: "Search failed" }, { status: 502 });
  }
}
