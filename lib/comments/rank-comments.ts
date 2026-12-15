import type { Comment } from "@/types/comment-types";

/** Share of feed slots allocated to donors after the guaranteed lead donor slot. */
const DONOR_MIX_WEIGHT = 0.75;

function compareEngagementThenRecency(a: Comment, b: Comment): number {
  const likeDiff = (b.likes_count ?? 0) - (a.likes_count ?? 0);
  if (likeDiff !== 0) return likeDiff;
  return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
}

/** Simple deterministic PRNG (mulberry32) so SSR and client hydration match for a given seed. */
function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Ranks top-level campaign comments with donors always leading the top,
 * while randomly mixing non-donor comments in at a lower weight (~25%)
 * so donor voices dominate (~75%) without hiding general community discussion.
 */
export function rankCommentsForFeed(
  comments: Comment[],
  seed?: number,
): Comment[] {
  if (comments.length <= 1) return [...comments];

  const donors = comments
    .filter((comment) => Boolean(comment.is_donor))
    .sort(compareEngagementThenRecency);
  const others = comments
    .filter((comment) => !comment.is_donor)
    .sort(compareEngagementThenRecency);

  if (donors.length === 0) return others;
  if (others.length === 0) return donors;

  const resolvedSeed =
    seed ??
    hashSeed(`${comments[0].cause_id}:${comments.length}:${donors[0].id}`);
  const nextRand = createSeededRandom(resolvedSeed);

  const ranked: Comment[] = [];
  let donorIdx = 0;
  let otherIdx = 0;

  // Always guarantee the top comment is a donor when donors exist.
  ranked.push(donors[donorIdx++]);

  while (donorIdx < donors.length && otherIdx < others.length) {
    if (nextRand() < DONOR_MIX_WEIGHT) {
      ranked.push(donors[donorIdx++]);
    } else {
      ranked.push(others[otherIdx++]);
    }
  }

  while (donorIdx < donors.length) ranked.push(donors[donorIdx++]);
  while (otherIdx < others.length) ranked.push(others[otherIdx++]);

  return ranked;
}
