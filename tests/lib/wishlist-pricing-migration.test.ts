/** @jest-environment node */
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { transpileModule, ModuleKind } from "typescript";
import * as commission from "@/lib/wishlist/commission";

describe("wishlist pricing migration", () => {
  it.each([null, 1, 2])(
    "migrates pricing version %s and excludes migrated rows",
    async (version) => {
      const row = {
        id: "legacy-item",
        price: 80000,
        contributed: 2500,
        funded_at: null,
        pricing_version: version,
        commission_collected: 0,
        wishlist: { status: "active", deleted_at: null },
      };
      const updateMany = jest.fn(async ({ where, data }) => {
        const matchesVersion = (value: number | null) =>
          where.OR.some(
            (condition: { pricing_version: null | { lt: number } }) =>
              condition.pricing_version === null
                ? value === null
                : value !== null && value < condition.pricing_version.lt,
          );
        expect(matchesVersion(3)).toBe(false);
        expect(matchesVersion(4)).toBe(false);
        if (!matchesVersion(row.pricing_version)) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      });
      const source = transpileModule(
        readFileSync("scripts/wishlist-commission/migrate-pricing.ts", "utf8"),
        { compilerOptions: { module: ModuleKind.CommonJS } },
      ).outputText;

      await new Promise<void>((resolve, reject) => {
        const client = {
          wishlist_items: { findMany: async () => [row], updateMany },
          $disconnect: async () => resolve(),
        };
        runInNewContext(source, {
          exports: {},
          require: (name: string) =>
            name === "@prisma/client"
              ? {
                  PrismaClient: function () {
                    return client;
                  },
                }
              : {
                  ...commission,
                  isWishlistCommissionEnabled: () => true,
                  wishlistCommissionBps: () => 500,
                },
          console: { log: jest.fn(), error: reject },
          process: {
            argv: ["node", "migration", "--apply", "--batch", "test"],
            exit: reject,
          },
        });
      });

      expect(updateMany).toHaveBeenCalledTimes(1);
      expect(row).toMatchObject({
        pricing_version: 3,
        funding_target: expect.anything(),
      });
      expect(
        String(
          (row as typeof row & { funding_target: unknown }).funding_target,
        ),
      ).toBe("80000");
      expect(row.contributed).toBe(2500);
    },
  );
});
