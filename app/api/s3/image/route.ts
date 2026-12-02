import { NextResponse } from "next/server";
import {
  CLEAN_PRESENTATION,
  isProcessedImageKey,
  loadProcessedImage,
  normalizeMediaKey,
} from "@/lib/media/cause-image-render";
import { classifyS3ReadKey, generatePresignedGetUrl } from "@/lib/s3/s3-utils";
import { getSessionUser } from "@/lib/auth/session-user";
import { isManager } from "@/lib/auth/admin-auth";

const IMAGE_CACHE_CONTROL =
  "public, max-age=2592000, s-maxage=31536000, stale-while-revalidate=86400";
const PRIVATE_CACHE_CONTROL = "private, no-store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function streamObjectBytes(key: string, cacheControl: string) {
  const url = await generatePresignedGetUrl(key);
  const upstream = await fetch(url);

  if (!upstream.ok || !upstream.body) {
    return NextResponse.json(
      { error: "Failed to load image" },
      { status: 404 },
    );
  }

  const headers: Record<string, string> = {
    "Cache-Control": cacheControl,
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

    const normalizedKey = normalizeMediaKey(rawKey);
    const policy = classifyS3ReadKey(normalizedKey);
    if (!policy) {
      return NextResponse.json({ error: "Invalid image key" }, { status: 400 });
    }

    if (policy.access === "private") {
      const sessionUser = await getSessionUser();
      if (!sessionUser) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      if (
        sessionUser.id !== policy.ownerId &&
        !(await isManager(sessionUser.id))
      ) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    const key = policy.key;
    const cacheControl =
      policy.access === "private" ? PRIVATE_CACHE_CONTROL : IMAGE_CACHE_CONTROL;

    if (searchParams.get("presentation") === "raw") {
      try {
        return await streamObjectBytes(key, cacheControl);
      } catch (error) {
        console.error("S3 raw streaming failed:", error);
        return NextResponse.json(
          { error: "Failed to load image" },
          { status: 500 },
        );
      }
    }

    if (
      policy.access === "public" &&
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

    if (policy.access === "private") {
      return NextResponse.redirect(url, {
        headers: { "Cache-Control": PRIVATE_CACHE_CONTROL },
      });
    }

    return NextResponse.redirect(url);
  } catch (error: any) {
    console.error("S3 Image Proxy Error:", error);
    return NextResponse.json(
      { error: "Failed to load image" },
      { status: 500 },
    );
  }
}
