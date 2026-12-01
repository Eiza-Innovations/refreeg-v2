jest.mock("@/lib/prisma", () => {
  const model = () => ({
    deleteMany: jest.fn(() => "op"),
    delete: jest.fn(() => "op"),
    update: jest.fn(() => "op"),
    updateMany: jest.fn(() => "op"),
  });
  return {
    prisma: {
      petition_comments: model(),
      petition_sections: model(),
      signatures: model(),
      petition_edit_sections: model(),
      petition_edits: model(),
      petitions: model(),
      $transaction: jest.fn().mockResolvedValue([]),
    },
  };
});

import { prisma } from "@/lib/prisma";
import { removePetition } from "@/lib/petitions/remove-petition";

const db = prisma as unknown as Record<string, any>;

describe("removePetition", () => {
  it("anonymizes signatures and soft-deletes the petition in one transaction", async () => {
    await removePetition("p1");

    expect(db.signatures.updateMany).toHaveBeenCalledWith({
      where: { petition_id: "p1" },
      data: expect.objectContaining({
        user_id: null,
        message: null,
        receipt_url: null,
        is_anonymous: true,
      }),
    });
    expect(db.signatures.deleteMany).not.toHaveBeenCalled();
    expect(db.petitions.update).toHaveBeenCalledWith({
      where: { id: "p1" },
      data: expect.objectContaining({
        title: "[Removed petition]",
        deleted_at: expect.any(Date),
        deleted_by: "owner",
      }),
    });
    expect(db.petitions.delete).not.toHaveBeenCalled();
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(db.$transaction.mock.calls[0][0]).toHaveLength(6);
  });
});
