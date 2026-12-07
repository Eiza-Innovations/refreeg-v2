import type { loadRiskInputs } from "@/lib/campaign-analytics/fraud-risk-data";

const STORY_MIN_LENGTH = 120;

const normalizeStory = (text: string) =>
  text.toLowerCase().replace(/\s+/g, " ").slice(0, 300);

/** Campaigns whose image or story also belongs to another creator. */
export function findTwins({
  causes,
  imageMatches,
  recentDescriptions,
}: Awaited<ReturnType<typeof loadRiskInputs>>) {
  const imageById = new Map<string, string>();
  const allWithImages = [
    ...causes
      .filter((c) => c.image)
      .map((c) => ({
        id: c.id,
        userId: c.userId,
        image: c.image!,
        title: c.title,
      })),
    ...imageMatches
      .filter((c) => c.image)
      .map((c) => ({
        id: c.id,
        userId: c.userId,
        image: c.image!,
        title: c.title,
      })),
  ];
  for (const cause of causes) {
    if (!cause.image) continue;
    const twin = allWithImages.find(
      (other) =>
        other.image === cause.image &&
        other.id !== cause.id &&
        other.userId !== cause.userId,
    );
    if (twin) imageById.set(cause.id, twin.title);
  }

  const storyById = new Map<string, string>();
  const storyEntries = recentDescriptions
    .filter((c) => (c.description?.length ?? 0) >= STORY_MIN_LENGTH)
    .map((c) => ({
      id: c.id,
      userId: c.userId,
      title: c.title,
      prefix: normalizeStory(c.description!),
    }));
  const byPrefix = new Map<string, typeof storyEntries>();
  for (const entry of storyEntries) {
    const list = byPrefix.get(entry.prefix) ?? [];
    list.push(entry);
    byPrefix.set(entry.prefix, list);
  }
  for (const cause of causes) {
    if ((cause.description?.length ?? 0) < STORY_MIN_LENGTH) continue;
    const prefix = normalizeStory(cause.description!);
    const twin = (byPrefix.get(prefix) ?? []).find(
      (other) => other.id !== cause.id && other.userId !== cause.userId,
    );
    if (twin) storyById.set(cause.id, twin.title);
  }

  return { imageById, storyById };
}
