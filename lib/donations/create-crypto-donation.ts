import "server-only";
import type { Prisma } from "@prisma/client";
import { recordCampaignFunding } from "@/lib/notifications/web-push-events";
import { addToRaised } from "@/lib/donations/add-to-raised";

import { sendCauseDonationEmails } from "@/lib/payments/cause-donation-emails";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { recordEventCore as recordEvent } from "@/lib/rewards/reward-core";
import { syncMilestoneRequirementsSafely } from "@/lib/causes/proof-milestones";

import type { CreateCryptoDonationParams } from "@/types/donation-types";

export async function createCryptoDonation(
  data: CreateCryptoDonationParams,
  breet?: Prisma.BreetDepositUncheckedCreateInput,
  guestReceiptEmail?: string | null,
) {
  try {
    let created = false;
    const result = await prisma.$transaction(async (tx) => {
      async function recordBreetDeposit(donationId: string) {
        if (!breet) return;
        const deposit = { ...breet, donationId };
        await tx.breetDeposit.upsert({
          where: {
            environment_tradeId: {
              environment: breet.environment,
              tradeId: breet.tradeId,
            },
          },
          create: deposit,
          update: deposit,
        });
        if (breet.intentId)
          await tx.cryptoPaymentIntent.update({
            where: { id: breet.intentId },
            data: { status: "received" },
          });
      }

      if (breet) {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`breet:${breet.environment}:${breet.tradeId}`}, 0))::text`;
        const existing = await tx.crypto_donations.findFirst({
          where: {
            OR: [
              { tx_hash: breet.tradeId },
              {
                tx_signature: data.tx_signature,
                recipient_address: data.recipient_address,
                OR: [{ tx_hash: null }, { tx_hash: data.tx_signature }],
              },
            ],
          },
        });
        if (existing) {
          if (
            existing.status !== "completed" ||
            Number(existing.amount_in_naira) !== data.amount_in_naira ||
            Number(existing.amount_in_crypto) !== data.amount_in_crypto ||
            existing.tx_signature !== data.tx_signature ||
            existing.currency !== data.currency ||
            existing.network !== data.network ||
            existing.cause_id !== data.cause_id ||
            existing.user_id !== (data.user_id || null) ||
            existing.recipient_address !== data.recipient_address
          )
            throw new Error("Existing crypto donation attribution mismatch");
          await recordBreetDeposit(existing.id);
          return existing;
        }
      }
      const donation = await tx.crypto_donations.create({
        data: {
          cause_id:
            data.cause_id && typeof data.cause_id === "string"
              ? data.cause_id.trim()
              : data.cause_id,

          user_id:
            data.user_id &&
            typeof data.user_id === "string" &&
            data.user_id.trim() !== ""
              ? data.user_id.trim()
              : null,

          amount_in_naira: data.amount_in_naira,
          amount_in_crypto: data.amount_in_crypto,
          status: data.status,

          tx_hash:
            data.tx_hash &&
            typeof data.tx_hash === "string" &&
            data.tx_hash.trim() !== ""
              ? data.tx_hash.trim()
              : null,

          tx_signature: data.tx_signature,
          donor_wallet_address: data.donor_wallet_address || null,
          recipient_address: data.recipient_address,
          network: data.network,
          currency: data.currency,
        },
      });

      const cause = await addToRaised(tx, data.cause_id, data.amount_in_naira);
      if (data.status === "completed" && breet?.environment !== "sandbox")
        await recordCampaignFunding(
          tx,
          cause,
          `crypto-donation:${donation.id}`,
          data.amount_in_naira,
        );

      await recordBreetDeposit(donation.id);
      created = true;
      return donation;
    });

    if (!created) return result;

    await syncMilestoneRequirementsSafely(data.cause_id);

    if (data.user_id) {
      try {
        await recordEvent({
          type: "donation",
          userId: data.user_id,
          amount: data.amount_in_naira,
          metadata: {
            cause_id: data.cause_id,
            donation_id: result.id,
            is_crypto: true,
            network: data.network,
            currency: data.currency,
          },
        });
      } catch (eventError) {
        console.error("Error recording crypto donation event:", eventError);
      }
    }

    try {
      const { eventBus } = await import("@/lib/event-bus");
      eventBus.emit("donation", {
        type: "donation",
        data: result,
        timestamp: new Date().toISOString(),
      });
    } catch (e) {
      console.error("Error emitting crypto donation SSE:", e);
    }

    if (data.status === "completed" && breet?.environment !== "sandbox") {
      try {
        const { notifyFollowersOfFunding } =
          await import("@/lib/donations/follower-milestones");
        await notifyFollowersOfFunding(data.cause_id, data.amount_in_naira);
      } catch (error) {
        console.error("Crypto follower milestone failed", error);
      }
      await sendCauseDonationEmails({
        causeId: data.cause_id,
        amount: data.amount_in_naira,
        donorId: data.user_id,
        donorEmail: guestReceiptEmail,
        reference: breet?.tradeId || data.tx_hash || data.tx_signature,
      });
    }

    revalidatePath(`/campaigns/${data.cause_id}`);
    revalidatePath("/causes");
    revalidatePath("/");
    if (data.user_id) {
      revalidatePath("/dashboard/donations");
    }

    return result;
  } catch (error) {
    console.error("Error creating crypto donation:", error);
    throw error;
  }
}
