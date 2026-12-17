import "server-only";
import type { Prisma } from "@prisma/client";

/** Adds a confirmed gift to the campaign total, inside the gift's transaction. */
export const addToRaised = (
  tx: Prisma.TransactionClient,
  causeId: string,
  amount: Prisma.DonationUncheckedCreateInput["amount"],
) =>
  tx.cause.update({
    where: { id: causeId },
    data: { raised: { increment: amount } },
  });
