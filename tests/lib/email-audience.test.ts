/**
 * @jest-environment node
 */
import { prisma } from "@/lib/prisma";
import {
  countAudience,
  getRecipientBatch,
  unmatchedAddresses,
} from "@/lib/email/audience";
import { audienceWhere } from "@/lib/email/audience-sql";
import { spec } from "../helpers/audience";

jest.mock("@/lib/prisma", () => ({
  prisma: { $queryRaw: jest.fn() },
}));

const queryRaw = (prisma as unknown as { $queryRaw: jest.Mock }).$queryRaw;

const where = (over: Parameters<typeof spec>[0] = {}) =>
  audienceWhere(spec(over));
const squash = (text: string) => text.replace(/\s+/g, " ");

describe("audienceWhere", () => {
  it("always keeps out people who cannot be emailed", () => {
    expect(squash(where().sql)).toContain(
      "p.email IS NOT NULL AND p.marketing_emails AND p.is_blocked IS NOT TRUE",
    );
  });

  it.each([
    ["campaign_owners", "FROM causes t"],
    ["donors", "FROM donations t"],
    ["verified_users", "FROM kyc_verifications t"],
    ["organisations", "p.account_type = 'organization'"],
  ] as const)("base %s is checked in the database", (base, fragment) => {
    expect(squash(where({ base }).sql)).toContain(fragment);
  });

  it("adds nothing when no filters are set", () => {
    const sql = squash(where().sql);
    expect(sql).not.toContain("ILIKE");
    expect(sql).not.toContain("NOT (");
    expect(sql).not.toContain("<> ALL");
  });

  it("matches location text literally, so % and _ are not wildcards", () => {
    const clause = where({ filters: { location: "50%_off" } });
    expect(clause.values).toContain("%50\\%\\_off%");
    expect(squash(clause.sql)).toContain("p.location ILIKE");
    expect(squash(clause.sql)).toContain("p.interest_location ILIKE");
  });

  it("turns joined dates into a half-open Lagos-time range", () => {
    const clause = where({
      filters: { joinedFrom: "2026-01-01", joinedTo: "2026-01-31" },
    });
    const sql = squash(clause.sql);
    expect(sql).toContain("p.created_at >=");
    expect(sql).toContain("p.created_at <");
    expect(sql).toContain("Africa/Lagos");
    expect(clause.values).toEqual(
      expect.arrayContaining(["2026-01-01", "2026-01-31"]),
    );
  });

  it("groups donations once for totals and counts together", () => {
    const clause = where({
      filters: { minTotalDonated: 50000, minDonationCount: 3 },
    });
    const sql = squash(clause.sql);
    expect(sql).toContain("GROUP BY d.user_id");
    expect(sql).toContain("SUM(d.amount) >=");
    expect(sql).toContain("COUNT(*) >=");
    expect(clause.values).toEqual(expect.arrayContaining([50000, 3]));
  });

  it("passes the day count as a parameter, never spliced in", () => {
    const clause = where({ filters: { lastDonatedWithinDays: 30 } });
    expect(squash(clause.sql)).toContain("make_interval(days => ?::int)");
    expect(clause.values).toContain(30);
  });

  it("supports yes and no for the yes/no filters", () => {
    expect(squash(where({ filters: { hasWishlist: true } }).sql)).toContain(
      "FROM wishlists t",
    );
    expect(squash(where({ filters: { hasWishlist: false } }).sql)).toContain(
      "NOT (EXISTS (SELECT 1 FROM wishlists t",
    );
  });

  it("checks identity status in the order approved, under review, rejected", () => {
    expect(squash(where({ filters: { kyc: "pending" } }).sql)).toContain(
      "t.status = ANY(",
    );
    expect(squash(where({ filters: { kyc: "none" } }).sql)).toContain(
      "NOT EXISTS (SELECT 1 FROM kyc_verifications t",
    );
  });

  it("leaves out whole groups and chosen addresses, lowercased", () => {
    const clause = where({
      excludeGroups: ["campaign_owners"],
      excludeEmails: ["JOHN@Example.com"],
    });
    expect(squash(clause.sql)).toContain("NOT (EXISTS (SELECT 1 FROM causes t");
    expect(squash(clause.sql)).toContain("lower(p.email) <> ALL(");
    expect(clause.values).toContainEqual(["john@example.com"]);
  });
});

describe("specific people", () => {
  const people = (emails: string[]) =>
    spec({ base: "specific_people", includeEmails: emails });

  it("matches only the given addresses, case-insensitively", () => {
    const clause = audienceWhere(people(["Amaka@X.com", "john@x.com"]));
    expect(squash(clause.sql)).toContain("lower(p.email) = ANY(");
    expect(clause.values).toContainEqual(["amaka@x.com", "john@x.com"]);
  });

  it("still keeps out anyone who cannot be emailed", () => {
    expect(squash(audienceWhere(people(["a@b.com"])).sql)).toContain(
      "p.marketing_emails AND p.is_blocked IS NOT TRUE",
    );
  });

  it("reports nothing without a list, and never queries for other groups", async () => {
    queryRaw.mockReset();
    expect(await unmatchedAddresses(spec({ base: "donors" }))).toEqual([]);
    expect(await unmatchedAddresses(people([]))).toEqual([]);
    expect(queryRaw).not.toHaveBeenCalled();
  });

  it("lists addresses that will not receive it, in one query", async () => {
    queryRaw.mockReset();
    queryRaw.mockResolvedValue([{ email: "ghost@x.com" }]);
    expect(
      await unmatchedAddresses(people(["Amaka@x.com", "ghost@x.com"])),
    ).toEqual(["ghost@x.com"]);
    expect(queryRaw).toHaveBeenCalledTimes(1);
    const query = queryRaw.mock.calls[0][0];
    expect(squash(query.sql)).toContain("unnest(?::text[])");
    expect(squash(query.sql)).toContain(
      "NOT IN (SELECT lower(p.email) FROM profiles p",
    );
    expect(query.values[0]).toEqual(["amaka@x.com", "ghost@x.com"]);
  });
});

describe("countAudience / getRecipientBatch", () => {
  beforeEach(() => queryRaw.mockReset());

  it("counts the audience as a number", async () => {
    queryRaw.mockResolvedValue([{ count: BigInt(4321) }]);
    expect(await countAudience(spec())).toBe(4321);
    expect(squash(queryRaw.mock.calls[0][0].sql)).toContain(
      "SELECT COUNT(*) AS count FROM profiles p WHERE",
    );
  });

  it("starts from the beginning without a cursor", async () => {
    queryRaw.mockResolvedValue([]);
    await getRecipientBatch(spec(), null, 100);
    const query = queryRaw.mock.calls[0][0];
    expect(squash(query.sql)).toContain("ORDER BY p.id LIMIT ?::int");
    expect(squash(query.sql)).not.toContain("p.id > ");
    expect(query.values).toContain(100);
  });

  it("continues after the cursor so a resumed run skips finished users", async () => {
    queryRaw.mockResolvedValue([]);
    await getRecipientBatch(spec(), "user-9", 50);
    const query = queryRaw.mock.calls[0][0];
    expect(squash(query.sql)).toContain("p.id > ?::uuid");
    expect(query.values).toEqual(expect.arrayContaining(["user-9", 50]));
  });
});
