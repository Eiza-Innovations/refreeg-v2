/**
 * @jest-environment node
 */
import { prisma } from "@/lib/prisma";
import { loadMergeTagValues } from "@/lib/email/merge-tag-data";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    donation: { groupBy: jest.fn() },
    cause: { groupBy: jest.fn() },
    signatures: { groupBy: jest.fn() },
  },
}));

const db = prisma as unknown as Record<
  "donation" | "cause" | "signatures",
  { groupBy: jest.Mock }
>;

const person = (id: string, overrides = {}) => ({
  id,
  email: `${id}@x.com`,
  firstName: null,
  lastName: null,
  displayName: null,
  fullName: null,
  ...overrides,
});

beforeEach(() => {
  db.donation.groupBy.mockResolvedValue([
    {
      userId: "u1",
      _sum: { amount: 25000 },
      _count: { _all: 7 },
      _max: { createdAt: new Date("2026-10-12T10:00:00Z") },
    },
  ]);
  db.cause.groupBy.mockResolvedValue([
    { userId: "u1", _sum: { raised: 1200000 } },
  ]);
  db.signatures.groupBy.mockResolvedValue([
    { user_id: "u1", _count: { _all: 4 } },
  ]);
});

describe("loadMergeTagValues", () => {
  it("queries nothing extra when only name tags are used", async () => {
    const values = await loadMergeTagValues(
      [person("u1", { firstName: "Amaka", lastName: "Obi" })],
      new Set(["first_name", "full_name"]),
    );
    expect(db.donation.groupBy).not.toHaveBeenCalled();
    expect(db.cause.groupBy).not.toHaveBeenCalled();
    expect(db.signatures.groupBy).not.toHaveBeenCalled();
    expect(values.get("u1")).toMatchObject({
      first_name: "Amaka",
      full_name: "Amaka Obi",
      email: "u1@x.com",
    });
  });

  it("loads each stat with one grouped query for the whole batch", async () => {
    const values = await loadMergeTagValues(
      [person("u1"), person("u2")],
      new Set([
        "total_donated",
        "donation_count",
        "last_donation_date",
        "campaign_raised",
        "petitions_signed",
      ]),
    );
    expect(db.donation.groupBy).toHaveBeenCalledTimes(1);
    expect(db.donation.groupBy.mock.calls[0][0].where).toEqual({
      userId: { in: ["u1", "u2"] },
      status: "completed",
    });
    expect(db.cause.groupBy.mock.calls[0][0].where.status).toBe("approved");
    expect(values.get("u1")).toMatchObject({
      total_donated: expect.stringContaining("25,000"),
      donation_count: "7",
      last_donation_date: "12 Oct 2026",
      campaign_raised: expect.stringContaining("1,200,000"),
      petitions_signed: "4",
    });
  });

  it("falls back for people with no activity or no name", async () => {
    const values = await loadMergeTagValues(
      [person("u2")],
      new Set(["total_donated", "last_donation_date", "petitions_signed"]),
    );
    expect(values.get("u2")).toMatchObject({
      first_name: "there",
      total_donated: expect.stringContaining("0"),
      donation_count: "0",
      last_donation_date: "not yet",
      petitions_signed: "0",
    });
  });
});
