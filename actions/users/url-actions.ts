"use server";

import { randomBytes } from "crypto";
import { getSessionUser } from "@/lib/auth/session-user";
import { prisma } from "@/lib/prisma";
import { shortLinkSchema } from "@/lib/schemas/short-link.schema";
import { entityPublicPath } from "@/lib/short-links";
import { getBaseURL } from "@/lib/utils";
import type { ShortLinkResult } from "@/types/short-link-types";

export async function createShortUrl(
  entityId: string,
  entityType: "cause" | "petition",
): Promise<ShortLinkResult> {
  if (!(await getSessionUser())) {
    return { success: false, error: "You need to be signed in." };
  }

  const target = shortLinkSchema.safeParse({ entityId, entityType });
  if (!target.success) {
    return { success: false, error: "Invalid share link request." };
  }

  const baseUrl = getBaseURL();
  const existing = await prisma.short_urls.findFirst({
    where: { entity_id: entityId, entity_type: entityType },
    select: { short_code: true },
  });
  if (existing) {
    return { success: true, shortUrl: `${baseUrl}/s/${existing.short_code}` };
  }

  const path = await entityPublicPath(target.data);
  if (!path) return { success: false, error: "This page no longer exists." };

  // 48 random bits: a collision is rejected by the unique index.
  const shortCode = randomBytes(6).toString("base64url");
  await prisma.short_urls.create({
    data: {
      short_code: shortCode,
      entity_id: entityId,
      entity_type: entityType,
      original_url: `${baseUrl}${path}`,
    },
    select: { id: true },
  });
  return { success: true, shortUrl: `${baseUrl}/s/${shortCode}` };
}
