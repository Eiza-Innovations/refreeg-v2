import "server-only";
import { prisma } from "@/lib/prisma";
import { postWalletEntry } from "@/lib/money-wallet/post-entry";

/** Safe to call again for the same charge: the reference posts only once. */
export async function creditWalletForDonation(
  reference: string,
  causeId: string,
  amountNaira: number,
) {
  const cause = await prisma.cause.findUnique({
    where: { id: causeId },
    select: { userId: true, title: true },
  });
  if (!cause?.userId) {
    throw new Error(`No creator to credit for charge ${reference}`);
  }

  await postWalletEntry({
    userId: cause.userId,
    type: "donation",
    amountKobo: BigInt(Math.round(amountNaira * 100)),
    key: `donation:${reference}`,
    title: `Donation · ${cause.title}`,
  });
}
