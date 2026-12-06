/**
 * @jest-environment node
 */
// listCauses/listPetitions are callable from the browser.
import { listCauses, countCauses } from "@/actions/causes/cause-list-actions";
import {
  listPetitions,
  countPetitions,
} from "@/actions/petitions/petition-actions";
import { searchOrganizations } from "@/actions/users/organization-actions";
import { prisma } from "@/lib/prisma";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    cause: { findMany: jest.fn(), count: jest.fn() },
    petitions: { findMany: jest.fn(), count: jest.fn() },
    organization: { findMany: jest.fn() },
  },
}));
jest.mock("@/lib/causes/search-fts", () => ({
  ftsCauseIds: jest.fn().mockResolvedValue(null),
  ftsPetitionIds: jest.fn().mockResolvedValue(null),
}));
jest.mock("@/lib/auth/auth", () => ({ auth: jest.fn() }));

const db = prisma as any;
const hostile = { userId: "someone-else", status: "pending" } as any;
const lastArgs = (mock: jest.Mock) => mock.mock.calls.at(-1)![0];

beforeEach(() => {
  db.cause.findMany.mockResolvedValue([]);
  db.petitions.findMany.mockResolvedValue([]);
  db.cause.count.mockResolvedValue(0);
  db.petitions.count.mockResolvedValue(0);
});

describe("public list actions", () => {
  it("ignore a caller's userId and status", async () => {
    await listCauses(hostile);
    await countCauses(hostile);
    await listPetitions(hostile);
    await countPetitions(hostile);

    for (const mock of [db.cause.findMany, db.cause.count]) {
      expect(lastArgs(mock).where.status).toBe("approved");
      expect(lastArgs(mock).where.userId).toBeUndefined();
    }
    for (const mock of [db.petitions.findMany, db.petitions.count]) {
      expect(lastArgs(mock).where.status).toBe("approved");
      expect(lastArgs(mock).where.user_id).toBeUndefined();
    }
  });

  it("never read the owner's email", async () => {
    await listCauses({ limit: 1 });
    await listPetitions({ limit: 1 });

    for (const mock of [db.cause.findMany, db.petitions.findMany]) {
      expect(lastArgs(mock).include.user.select.email).toBeUndefined();
    }
  });

  it("keep ended campaigns out of a search count", async () => {
    await countCauses({ search: "water" });

    const { where } = lastArgs(db.cause.count);
    expect(where.OR).toEqual([
      { end_date: null },
      { end_date: { gt: expect.any(Date) } },
    ]);
    expect(where.AND[0].OR).toContainEqual({
      title: { contains: "water", mode: "insensitive" },
    });
  });
});

describe("searchOrganizations", () => {
  it("reports a database failure instead of returning nothing", async () => {
    db.organization.findMany.mockRejectedValue(new Error("db down"));

    await expect(searchOrganizations("water")).rejects.toThrow("db down");
  });
});
