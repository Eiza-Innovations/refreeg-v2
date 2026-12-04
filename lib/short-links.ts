import { causePublicPath } from "@/lib/causes/slug";
import { prisma } from "@/lib/prisma";
import {
  shortLinkSchema,
  type ShortLinkTarget,
} from "@/lib/schemas/short-link.schema";

/** Site path of the shared page, or null when it does not exist. */
export async function entityPublicPath({
  entityId,
  entityType,
}: ShortLinkTarget): Promise<string | null> {
  if (entityType === "cause") {
    const cause = await prisma.cause.findUnique({
      where: { id: entityId },
      select: { id: true, slug: true },
    });
    return cause ? causePublicPath(cause) : null;
  }

  const petition = await prisma.petitions.findUnique({
    where: { id: entityId },
    select: { id: true },
  });
  return petition ? `/petitions/${petition.id}` : null;
}

/** Counts the click and returns where `/s/<code>` should redirect. */
export async function openShortLink(shortCode: string): Promise<string | null> {
  const link = await prisma.short_urls.findUnique({
    where: { short_code: shortCode },
    select: { entity_id: true, entity_type: true },
  });
  if (!link) return null;

  // The destination comes from the entity, never from the stored URL, so an
  // old or tampered row cannot send visitors anywhere else.
  const target = shortLinkSchema.safeParse({
    entityId: link.entity_id,
    entityType: link.entity_type,
  });
  const path = target.success ? await entityPublicPath(target.data) : null;
  if (!path) return null;

  await prisma.short_urls.update({
    where: { short_code: shortCode },
    data: { clicks: { increment: 1 } },
    select: { id: true },
  });
  return path;
}
