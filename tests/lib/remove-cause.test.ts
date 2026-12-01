jest.mock("@/lib/prisma", () => ({
  prisma: { $transaction: jest.fn() },
}));

import { prisma } from "@/lib/prisma";
import {
  CauseDeleteBlockedError,
  removeCause,
} from "@/lib/causes/remove-cause";

const model = () => ({
  deleteMany: jest.fn(),
  delete: jest.fn(),
  update: jest.fn(),
  count: jest.fn().mockResolvedValue(0),
});

function setup() {
  const tx = {
    donation: model(),
    crypto_donations: model(),
    comments: model(),
    campaign_follows: model(),
    cause_shares: model(),
    cause_sections: model(),
    cause_edit_sections: model(),
    cause_edits: model(),
    cause: model(),
  };
  (prisma.$transaction as jest.Mock).mockImplementation((run) => run(tx));
  return tx;
}

describe("removeCause", () => {
  it("soft-deletes an unfunded campaign and removes personal dependents", async () => {
    const tx = setup();

    await removeCause("c1");

    expect(tx.comments.deleteMany).toHaveBeenCalledWith({
      where: { cause_id: "c1" },
    });
    expect(tx.cause.update).toHaveBeenCalledWith({
      where: { id: "c1" },
      data: expect.objectContaining({
        title: "[Removed campaign]",
        image: null,
        deleted_at: expect.any(Date),
        deleted_by: "owner",
      }),
    });
    expect(tx.cause.delete).not.toHaveBeenCalled();
    expect(tx.cause_shares.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses a campaign that received donations", async () => {
    const tx = setup();
    tx.donation.count.mockResolvedValue(2);

    await expect(removeCause("c1")).rejects.toBeInstanceOf(
      CauseDeleteBlockedError,
    );
    expect(tx.cause.delete).not.toHaveBeenCalled();
    expect(tx.cause.update).not.toHaveBeenCalled();
  });

  it("refuses a campaign that received crypto donations", async () => {
    const tx = setup();
    tx.crypto_donations.count.mockResolvedValue(1);

    await expect(removeCause("c1")).rejects.toBeInstanceOf(
      CauseDeleteBlockedError,
    );
    expect(tx.cause.delete).not.toHaveBeenCalled();
    expect(tx.cause.update).not.toHaveBeenCalled();
  });
});
