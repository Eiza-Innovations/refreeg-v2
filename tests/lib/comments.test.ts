import { Prisma } from "@prisma/client";
import type { Comment } from "@/types/comment-types";
import { rankCommentsForFeed } from "@/lib/comments/rank-comments";

const mockCommentsCreate = jest.fn();
const mockCommentsFindUnique = jest.fn();
const mockTransaction = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    comments: {
      create: (...args: unknown[]) => mockCommentsCreate(...args),
      findUnique: (...args: unknown[]) => mockCommentsFindUnique(...args),
    },
    $transaction: (...args: unknown[]) => mockTransaction(...args),
  },
}));

import { createCommentFromDonation } from "@/lib/comments/donation-comment";
import { toggleCommentLikeCore } from "@/lib/comments/comment-service";

function makeComment(overrides: Partial<Comment> & { id: string }): Comment {
  return {
    cause_id: "cause-1",
    user_id: "user-1",
    content: "Keep going!",
    created_at: "2026-12-14T12:00:00.000Z",
    updated_at: "2026-12-14T12:00:00.000Z",
    is_edited: false,
    parent_id: null,
    is_donor: false,
    likes_count: 0,
    liked_by_me: false,
    user: { full_name: "Ada", profile_photo: null, username: "ada" },
    ...overrides,
  };
}

describe("rankCommentsForFeed", () => {
  it("always places a donor first and gives donors the majority of top slots while mixing non-donors", () => {
    const donors = Array.from({ length: 8 }, (_, idx) =>
      makeComment({
        id: `donor-${idx}`,
        is_donor: true,
        likes_count: 10 - idx,
        created_at: `2026-12-14T12:0${idx}:00.000Z`,
      }),
    );
    const others = Array.from({ length: 8 }, (_, idx) =>
      makeComment({
        id: `other-${idx}`,
        is_donor: false,
        likes_count: 10 - idx,
        created_at: `2026-12-14T12:0${idx}:00.000Z`,
      }),
    );

    const ranked = rankCommentsForFeed([...others, ...donors], 42);
    expect(ranked).toHaveLength(16);
    // Lead slot is always the highest-ranked donor
    expect(ranked[0].id).toBe("donor-0");

    // In the first 8 slots, donors should outnumber non-donors while still allowing non-donors in
    const topHalf = ranked.slice(0, 8);
    const donorCountTopHalf = topHalf.filter((c) => c.is_donor).length;
    const otherCountTopHalf = topHalf.filter((c) => !c.is_donor).length;
    expect(donorCountTopHalf).toBeGreaterThan(otherCountTopHalf);
    expect(otherCountTopHalf).toBeGreaterThan(0);

    // Deterministic for the same seed (safe for SSR hydration)
    expect(rankCommentsForFeed([...others, ...donors], 42)).toEqual(ranked);
  });

  it("handles non-donor-only and empty lists cleanly", () => {
    expect(rankCommentsForFeed([])).toEqual([]);
    const onlyOthers = [
      makeComment({ id: "a", likes_count: 1 }),
      makeComment({ id: "b", likes_count: 5 }),
    ];
    expect(rankCommentsForFeed(onlyOthers).map((c) => c.id)).toEqual([
      "b",
      "a",
    ]);
  });
});

describe("createCommentFromDonation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("skips empty or whitespace-only messages", async () => {
    const res = await createCommentFromDonation({
      donationId: "don-1",
      causeId: "cause-1",
      message: "   ",
    });
    expect(res).toBeNull();
    expect(mockCommentsCreate).not.toHaveBeenCalled();
  });

  it("strips user_id and sets Anonymous when donation is anonymous", async () => {
    mockCommentsCreate.mockResolvedValue({ id: "c-1", donation_id: "don-1" });

    await createCommentFromDonation({
      donationId: "don-1",
      causeId: "cause-1",
      userId: "user-secret",
      donorName: "Victoria",
      message: "Praying for a speedy recovery",
      isAnonymous: true,
    });

    expect(mockCommentsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          cause_id: "cause-1",
          user_id: null,
          author_name: "Anonymous",
          donation_id: "don-1",
          content: "Praying for a speedy recovery",
        }),
      }),
    );
  });

  it("creates guest donor comment with donorName when userId is null", async () => {
    mockCommentsCreate.mockResolvedValue({ id: "c-2", donation_id: "don-2" });

    await createCommentFromDonation({
      donationId: "don-2",
      causeId: "cause-1",
      userId: null,
      donorName: "Chidi",
      message: "Stay strong!",
      isAnonymous: false,
    });

    expect(mockCommentsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          user_id: null,
          author_name: "Chidi",
          donation_id: "don-2",
          content: "Stay strong!",
        }),
      }),
    );
  });

  it("is idempotent when donation_id already exists (P2002)", async () => {
    const uniqueError = new Prisma.PrismaClientKnownRequestError(
      "Unique constraint failed",
      { code: "P2002", clientVersion: "6.19.3" },
    );
    mockCommentsCreate.mockRejectedValue(uniqueError);

    const res = await createCommentFromDonation({
      donationId: "don-dup",
      causeId: "cause-1",
      message: "Already recorded",
    });
    expect(res).toBeNull();
  });
});

describe("toggleCommentLikeCore", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns null when target comment does not exist", async () => {
    mockCommentsFindUnique.mockResolvedValue(null);
    const result = await toggleCommentLikeCore("missing-id", "user-1");
    expect(result).toBeNull();
  });

  it("adds a heart when not liked yet and removes it when already liked", async () => {
    mockCommentsFindUnique.mockResolvedValue({ id: "comment-1" });

    const txAdd = {
      comment_likes: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: "like-1" }),
        delete: jest.fn(),
        count: jest.fn().mockResolvedValue(1),
      },
    };
    mockTransaction.mockImplementationOnce(
      async (cb: (tx: typeof txAdd) => unknown) => cb(txAdd),
    );

    const liked = await toggleCommentLikeCore("comment-1", "user-1");
    expect(liked).toEqual({ liked: true, likes_count: 1 });
    expect(txAdd.comment_likes.create).toHaveBeenCalledTimes(1);

    const txRemove = {
      comment_likes: {
        findUnique: jest.fn().mockResolvedValue({ id: "like-1" }),
        create: jest.fn(),
        delete: jest.fn().mockResolvedValue({ id: "like-1" }),
        count: jest.fn().mockResolvedValue(0),
      },
    };
    mockTransaction.mockImplementationOnce(
      async (cb: (tx: typeof txRemove) => unknown) => cb(txRemove),
    );

    const unliked = await toggleCommentLikeCore("comment-1", "user-1");
    expect(unliked).toEqual({ liked: false, likes_count: 0 });
    expect(txRemove.comment_likes.delete).toHaveBeenCalledWith({
      where: { id: "like-1" },
    });
  });
});
