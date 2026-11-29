import { createHash, timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { warmProcessedImage } from "@/lib/media/cause-image-render";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// remote-deploy.sh derives the same token from AUTH_SECRET, so no extra
// secret has to be provisioned. Without AUTH_SECRET the route stays closed.
function expectedToken(): string | null {
  const secret = process.env.AUTH_SECRET;
  if (!secret) return null;
  return createHash("sha256")
    .update(`refreeg-cache-warm:${secret}`)
    .digest("hex");
}

function isAuthorized(req: NextRequest): boolean {
  const expected = expectedToken();
  const header = req.headers.get("authorization") || "";
  const provided = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!expected || provided.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
}

/** Renders every cause cover, wishlist cover and wishlist item photo into the
 * disk cache, one at a time, so the first page view is never a cache miss. */
export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [causes, wishlists, items] = await Promise.all([
    prisma.cause.findMany({
      where: { image: { not: null } },
      select: { image: true },
    }),
    prisma.wishlists.findMany({
      where: { image_url: { not: null } },
      select: { image_url: true },
    }),
    prisma.wishlist_items.findMany({
      where: { image_url: { not: null } },
      select: { image_url: true },
    }),
  ]);

  const images = [
    ...causes.map((c) => c.image),
    ...wishlists.map((w) => w.image_url),
    ...items.map((i) => i.image_url),
  ].filter((value): value is string => Boolean(value));
  const unique = [...new Set(images)];

  const counts = { rendered: 0, cached: 0, skipped: 0, failed: 0 };
  for (const image of unique) {
    try {
      counts[await warmProcessedImage(image)]++;
    } catch (error) {
      counts.failed++;
      console.error("Image warm failed:", image, error);
    }
  }

  return NextResponse.json({ total: unique.length, ...counts });
}
