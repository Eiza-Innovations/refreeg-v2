import { appUrl as getAppUrl } from "@/lib/app-url";
import "server-only";

import { prisma } from "@/lib/prisma";
import {
  sendCauseDonationReceiptEmail,
  sendDonationReceivedEmail,
} from "@/services/mail";
import type { CauseDonationEmailInput } from "@/types/donation-types";

export async function sendCauseDonationEmails(
  {
    causeId,
    amount,
    donorId,
    donorName,
    donorEmail,
    donorMessage,
    reference,
    isAnonymous,
  }: CauseDonationEmailInput,
  waitForDelivery = true,
) {
  const [campaign, donor] = await Promise.allSettled([
    prisma.cause.findUnique({
      where: { id: causeId },
      select: {
        title: true,
        raised: true,
        goal: true,
        user: { select: { fullName: true, email: true } },
      },
    }),
    donorId
      ? prisma.user.findUnique({
          where: { id: donorId },
          select: { fullName: true, email: true },
        })
      : null,
  ]);

  if (campaign.status === "rejected") {
    console.error(
      "Error loading campaign for donation emails:",
      campaign.reason,
    );
  }
  if (donor.status === "rejected") {
    console.error("Error loading donor for donation emails:", donor.reason);
  }

  const cause = campaign.status === "fulfilled" ? campaign.value : null;
  const account = donor.status === "fulfilled" ? donor.value : null;
  const name = isAnonymous ? null : donorName || account?.fullName || null;
  const email = donorEmail || account?.email;
  const appUrl = getAppUrl();

  const delivery = Promise.allSettled([
    cause?.user?.email &&
      sendDonationReceivedEmail({
        to: cause.user.email,
        ownerName: cause.user.fullName || "Campaign Owner",
        donorName: isAnonymous ? "An anonymous donor" : name || "A donor",
        causeTitle: cause.title,
        amount,
        causeUrl: `${appUrl}/campaigns/${causeId}`,
        amountRaised: Number(cause.raised),
        goalAmount: Number(cause.goal),
      }),
    email &&
      sendCauseDonationReceiptEmail({
        to: email,
        donorName: name,
        causeTitle: cause?.title ?? "a RefreeG cause",
        amount,
        causeUrl: `${appUrl}/causes/${causeId}`,
        reference,
        donorMessage,
        isAnonymous,
      }),
  ]).then((results) => {
    for (const result of results) {
      if (result.status === "rejected") {
        console.error("Error sending donation email:", result.reason);
      }
    }
  });

  if (waitForDelivery) await delivery;
}
