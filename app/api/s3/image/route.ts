import { NextResponse } from "next/server";
import {
  CLEAN_PRESENTATION,
  isProcessedImageKey,
  loadProcessedImage,
  normalizeMediaKey,
} from "@/lib/media/cause-image-render";
import { generatePresignedGetUrl } from "@/lib/s3/s3-utils";

const IMAGE_CACHE_CONTROL =
  "public, max-age=2592000, s-maxage=31536000, stale-while-revalidate=86400";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function streamObjectBytes(key: string) {
  const url = await generatePresignedGetUrl(key);
  const upstream = await fetch(url);

  if (!upstream.ok || !upstream.body) {
    return NextResponse.json(
      { error: "Failed to load image" },
      { status: 404 },
    );
  }

  const headers: Record<string, string> = {
    "Cache-Control": IMAGE_CACHE_CONTROL,
  };
  const contentType = upstream.headers.get("content-type");
  if (contentType) headers["Content-Type"] = contentType;
  const contentLength = upstream.headers.get("content-length");
  if (contentLength) headers["Content-Length"] = contentLength;

  return new Response(upstream.body, { headers });
}

async function presentImage(key: string) {
  const image = await loadProcessedImage(key);

  return new Response(
    image.kind === "cached" ? image.body : new Uint8Array(image.output),
    {
      headers: {
        "Cache-Control": IMAGE_CACHE_CONTROL,
        "Content-Type":
          image.kind === "cached" ? image.contentType : "image/jpeg",
        "X-RefreeG-Media-Presentation":
          image.kind === "cached" ? "cached" : image.presentation,
      },
    },
  );
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const rawKey = searchParams.get("key");

    if (!rawKey) {
      return NextResponse.json(
        { error: "Missing key parameter" },
        { status: 400 },
      );
    }

    const key = normalizeMediaKey(rawKey);

    if (searchParams.get("presentation") === "raw") {
      try {
        return await streamObjectBytes(key);
      } catch (error) {
        console.error("S3 raw streaming failed:", error);
        return NextResponse.json(
          { error: "Failed to load image" },
          { status: 500 },
        );
      }
    }

    // Cause covers, wishlist covers and wishlist item photos all use the
    // clean-v3 presentation: rendered once with sharp, cached on disk, and
    // streamed as bytes the Next.js optimizer can resize.
    if (
      searchParams.get("presentation") === CLEAN_PRESENTATION &&
      isProcessedImageKey(key)
    ) {
      try {
        return await presentImage(key);
      } catch (error) {
        console.error("Image presentation failed, serving original:", error);
      }
    }

    const url = await generatePresignedGetUrl(key);

    return NextResponse.redirect(url);
  } catch (error: any) {
    console.error("S3 Image Proxy Error:", error);
    return NextResponse.json(
      { error: "Failed to load image" },
      { status: 500 },
    );
  }
}
