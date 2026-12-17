import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { EizaSupplyTotals } from "@/types/eiza-supply-types";

type Db = Prisma.TransactionClient | typeof prisma;

/** Approved mints minus approved burns, and what users hold. */
export async function getEizaSupplyTotals(
  db: Db = prisma,
): Promise<EizaSupplyTotals & { holders: number }> {
  const [sums, held] = await Promise.all([
    db.eizaSupplyRequest.groupBy({
      by: ["action"],
      where: { status: "approved" },
      _sum: { amount: true },
    }),
    db.user.aggregate({
      where: { total_points: { gt: 0 } },
      _sum: { total_points: true },
      _count: { _all: true },
    }),
  ]);
  const sumOf = (action: "mint" | "burn") =>
    sums.find((row) => row.action === action)?._sum.amount ?? 0;
  const burnedToDate = sumOf("burn");

  return {
    totalSupply: sumOf("mint") - burnedToDate,
    inCirculation: held._sum.total_points ?? 0,
    holders: held._count._all,
    burnedToDate,
  };
}
