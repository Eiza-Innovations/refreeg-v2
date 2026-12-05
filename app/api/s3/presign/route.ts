import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/auth";
import { generatePresignedPutUrl, generateS3Key } from "@/lib/s3/s3-utils";
import type { S3EntityType, S3MediaType } from "@/types/s3-types";
import { sanitizeFilename } from "@/lib/s3/sanitize-filename";
import { validateUpload } from "@/lib/s3/upload-policy";

export const dynamic = "force-dynamic";

type PresignBody = {
  filename?: string;
  contentType?: string;
  entityType?: string;
  entityId?: string;
  mediaType?: string;
  fileSize?: number;
};

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as PresignBody;
    const filename = sanitizeFilename(body.filename || "upload.bin");
    const contentType = body.contentType || "application/octet-stream";
    const entityType = body.entityType as S3EntityType;
    const mediaType = (body.mediaType || "images") as S3MediaType;
    const entityId = body.entityId;
    const fileSize = Number(body.fileSize ?? 0);

    const invalid = validateUpload({
      entityType,
      mediaType,
      entityId,
      contentType,
      size: fileSize,
    });
    if (invalid) {
      return NextResponse.json({ error: invalid }, { status: 400 });
    }

    const uniqueId = randomUUID();
    const safeName = `${uniqueId}_${filename}`;

    const key = generateS3Key({
      entityType,
      userId,
      entityId,
      mediaType,
      filename: safeName,
    });

    const uploadUrl = await generatePresignedPutUrl(
      key,
      contentType,
      900,
      fileSize,
    );

    return NextResponse.json({
      uploadUrl,
      key,
      contentType,
      expiresIn: 900,
    });
  } catch (error: any) {
    console.error("S3 presign error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to create upload URL" },
      { status: 500 },
    );
  }
}
