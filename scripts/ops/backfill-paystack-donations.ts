/**
 * Records successful Paystack charges whose metadata was lost, taking the
 * campaign and gift amount from the payment funnel. Dry run unless --apply.
 * Sends no receipts or notifications.
 *
 *   tsx scripts/ops/backfill-paystack-donations.ts <reference...> [--apply]
 */
import "dotenv/config";
import { recordDonation } from "../../lib/donations/record-donation";
import { calculatePaymentBreakdown } from "../../lib/payments/fee-breakdown";
import { prisma } from "../../lib/prisma";
import Paystack from "../../services/paystack";

const apply = process.argv.includes("--apply");
const references = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));

// Metadata held the tip, so recover it from the total actually charged.
function findTip(gift: number, chargedKobo: number) {
  for (let tip = 0; tip <= gift; tip++) {
    const { totalCharge } = calculatePaymentBreakdown({
      amount: gift,
      tipAmount: tip,
    });
    if (Math.round(totalCharge * 100) === chargedKobo) return tip;
  }
  return null;
}

async function backfill(reference: string) {
  const skip = (reason: string) => console.log(`SKIP ${reference}: ${reason}`);

  const existing = await prisma.donation.findUnique({
    where: { paystack_reference: reference },
    select: { id: true },
  });
  if (existing) return skip("already recorded");

  const intent = await prisma.campaign_funnel_events.findFirst({
    where: { reference, step: "payment" },
    orderBy: { created_at: "desc" },
    select: { amount: true, cause_id: true, user_id: true },
  });
  if (!intent?.amount) return skip("no funnel record of campaign and amount");

  const tx = await Paystack.verifyTransactionFull(reference);
  if (tx.status !== "success") return skip(`status is ${tx.status}`);
  if (tx.currency !== "NGN") return skip(`currency is ${tx.currency}`);

  const gift = Number(intent.amount);
  const tip = findTip(gift, Number(tx.amount));
  if (tip === null) {
    return skip(`charged ${tx.amount} kobo does not fit a gift of ${gift}`);
  }

  const email: string = tx.customer.email;
  console.log(
    `${apply ? "RECORD" : "WOULD RECORD"} ${reference}: campaign ${intent.cause_id}, gift ${gift}, tip ${tip}, ${email}, paid ${tx.paid_at}`,
  );
  if (!apply) return;

  try {
    // The donor's anonymity choice was lost too, so default to anonymous.
    await recordDonation(
      {
        causeId: intent.cause_id,
        userId: intent.user_id,
        paystack_reference: reference,
        payment_provider: "paystack",
        amount: gift,
        tip_amount: tip,
        name: "Anonymous",
        email,
        is_anonymous: true,
        status: "completed",
        createdAt: new Date(tx.paid_at),
      },
      false,
    );
  } catch (error) {
    // A late webhook can record the same reference first.
    if ((error as { code?: string }).code === "P2002") {
      return skip("already recorded");
    }
    throw error;
  }
}

async function main() {
  if (references.length === 0) throw new Error("Pass at least one reference");
  for (const reference of references) await backfill(reference);
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
