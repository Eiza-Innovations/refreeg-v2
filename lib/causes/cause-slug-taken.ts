import { prisma } from "@/lib/prisma";

export async function isCauseSlugTaken(
  slug: string,
  excludeCauseId?: string,
): Promise<boolean> {
  const existing = await prisma.cause.findFirst({
    where: {
      slug,
      ...(excludeCauseId ? { id: { not: excludeCauseId } } : {}),
    },
    select: { id: true },
  });
  return !!existing;
}
