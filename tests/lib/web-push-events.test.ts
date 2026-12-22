/** @jest-environment node */
import type { Prisma } from "@prisma/client";
import {
  recordCampaignFunding,
  recordWishlistFunding,
  recordWebEvent,
} from "@/lib/notifications/web-push-events";

describe("durable web push events", () => {
  const createMany = jest.fn().mockResolvedValue({ count: 1 });
  const tx = {
    web_push_events: { createMany },
    wishlist_items: {
      findMany: jest
        .fn()
        .mockResolvedValue([
          { price: 200, funding_target: 200, contributed: 150 },
        ]),
    },
  } as unknown as Prisma.TransactionClient;
  beforeEach(() => createMany.mockClear());

  it("records one deterministic publication key", async () => {
    await recordWebEvent(tx, "campaign:published:c1", "publication", "c1");
    expect(createMany).toHaveBeenCalledWith({
      data: [
        {
          key: "campaign:published:c1",
          kind: "publication",
          target_id: "c1",
          payload: {},
        },
      ],
      skipDuplicates: true,
    });
  });

  it("records a donation and every reached milestone using stable keys", async () => {
    await recordCampaignFunding(
      tx,
      { id: "c1", raised: 75, goal: 100 },
      "donation:d1",
      60,
    );
    expect(createMany.mock.calls[0][0].data[0].key).toBe("donation:d1");
    expect(
      createMany.mock.calls[1][0].data.map((row: { key: string }) => row.key),
    ).toEqual([
      "campaign:c1:milestone:25",
      "campaign:c1:milestone:50",
      "campaign:c1:milestone:75",
    ]);
    expect(createMany.mock.calls[1][0].skipDuplicates).toBe(true);
  });

  it("uses gross wishlist totals and item completion keys", async () => {
    await recordWishlistFunding(tx, "w1", "g1", 150, [
      { itemId: "i1", itemName: "Book" },
    ]);
    expect(
      createMany.mock.calls[1][0].data.map((row: { key: string }) => row.key),
    ).toEqual([
      "wishlist:w1:milestone:25",
      "wishlist:w1:milestone:50",
      "wishlist:w1:milestone:75",
      "wishlist:item:i1:funded",
    ]);
  });
});
