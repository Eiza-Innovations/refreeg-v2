/**
 * @jest-environment node
 */
jest.mock("@/lib/notifications/web-push-events", () => ({
  recordWebEvent: jest.fn().mockResolvedValue(undefined),
  recordCampaignFunding: jest.fn().mockResolvedValue(undefined),
  recordWishlistFunding: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    web_push_events: { createManyAndReturn: jest.fn().mockResolvedValue([]) },
    crypto_donations: {
      create: jest.fn(),
    },
    $transaction: jest.fn(),
    cause: { findUnique: jest.fn() },
    user: { findUnique: jest.fn() },
  },
}));

jest.mock("@/lib/rewards/reward-core", () => ({
  recordEventCore: jest.fn(),
}));

jest.mock("@/lib/event-bus", () => ({
  eventBus: {
    emit: jest.fn(),
  },
}));

jest.mock("@/services/mail", () => ({
  sendCauseDonationReceiptEmail: jest.fn(),
  sendDonationReceivedEmail: jest.fn(),
}));

import {
  sendCauseDonationReceiptEmail,
  sendDonationReceivedEmail,
} from "@/services/mail";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { recordEventCore as recordEvent } from "@/lib/rewards/reward-core";
import { createCryptoDonation } from "@/lib/donations/create-crypto-donation";

const mockPrisma = prisma as unknown as {
  crypto_donations: { create: jest.Mock };
  $transaction: jest.Mock;
};

describe("createCryptoDonation module", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (recordEvent as jest.Mock).mockResolvedValue({});
    jest.mocked(prisma.cause.findUnique).mockResolvedValue({
      title: "Help School",
      raised: 50000,
      goal: 100000,
      user: { fullName: "Organizer", email: "organizer@example.com" },
    } as never);
    jest.mocked(prisma.user.findUnique).mockResolvedValue({
      fullName: "Donor",
      email: "donor@example.com",
    } as never);
  });

  describe("createCryptoDonation", () => {
    it("creates crypto donation and increments cause raised", async () => {
      const donation = {
        id: "crypto-don-1",
        cause_id: "cause-1",
        amount_in_naira: 50000,
        amount_in_crypto: 0.5,
        status: "completed",
        tx_signature: "sig-123",
        network: "solana",
        currency: "SOL",
      };

      mockPrisma.$transaction.mockImplementation(async (callback) =>
        callback({
          crypto_donations: {
            create: jest.fn().mockResolvedValue(donation),
          },
          cause: {
            update: jest.fn().mockResolvedValue({}),
          },
        }),
      );

      const result = await createCryptoDonation({
        cause_id: "cause-1",
        user_id: "user-1",
        amount_in_naira: 50000,
        amount_in_crypto: 0.5,
        status: "completed",
        tx_hash: "",
        tx_signature: "sig-123",
        recipient_address: "sol-wallet",
        network: "solana",
        currency: "SOL",
      });

      expect(result).toEqual(donation);
      expect(recordEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "donation",
          userId: "user-1",
          amount: 50000,
          metadata: expect.objectContaining({ is_crypto: true }),
        }),
      );
      expect(revalidatePath).toHaveBeenCalledWith("/campaigns/cause-1");
      expect(sendDonationReceivedEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: "organizer@example.com",
          donorName: "Donor",
          amount: 50000,
        }),
      );
      expect(sendCauseDonationReceiptEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: "donor@example.com",
          donorName: "Donor",
          amount: 50000,
          reference: "sig-123",
        }),
      );
    });

    it.each(["guest@example.com", null])(
      "handles a guest receipt address of %s",
      async (guestEmail) => {
        const donation = {
          id: "crypto-don-2",
          cause_id: "cause-1",
          amount_in_naira: 10000,
          amount_in_crypto: 0.1,
          status: "completed",
          tx_signature: "sig-456",
          network: "polygon",
          currency: "MATIC",
        };

        mockPrisma.$transaction.mockImplementation(async (callback) =>
          callback({
            crypto_donations: {
              create: jest.fn().mockResolvedValue(donation),
            },
            cause: {
              update: jest.fn().mockResolvedValue({}),
            },
          }),
        );

        await createCryptoDonation(
          {
            cause_id: "cause-1",
            user_id: null,
            amount_in_naira: 10000,
            amount_in_crypto: 0.1,
            status: "completed",
            tx_signature: "sig-456",
            recipient_address: "0xABC",
            network: "polygon",
            currency: "MATIC",
          },
          undefined,
          guestEmail,
        );

        expect(recordEvent).not.toHaveBeenCalled();
        expect(sendDonationReceivedEmail).toHaveBeenCalledTimes(1);
        if (guestEmail) {
          expect(sendCauseDonationReceiptEmail).toHaveBeenCalledWith(
            expect.objectContaining({
              to: guestEmail,
              reference: "sig-456",
            }),
          );
        } else {
          expect(sendCauseDonationReceiptEmail).not.toHaveBeenCalled();
        }
      },
    );
  });
});

describe("Breet donation replay", () => {
  it("does not increment a campaign or emit rewards for an already verified trade", async () => {
    jest.clearAllMocks();
    const data = {
      cause_id: "cause",
      user_id: null,
      amount_in_naira: 21000,
      amount_in_crypto: 15,
      status: "completed",
      tx_hash: "breet-trade",
      tx_signature: "tx",
      recipient_address: "wallet",
      network: "Solana Mainnet",
      currency: "USDT",
    };
    const existing = { id: "existing", ...data };
    const tx = {
      $queryRaw: jest.fn(),
      crypto_donations: {
        findFirst: jest.fn().mockResolvedValue(existing),
        create: jest.fn(),
      },
      cause: { update: jest.fn() },
      breetDeposit: { upsert: jest.fn() },
      cryptoPaymentIntent: { update: jest.fn() },
    };
    mockPrisma.$transaction.mockImplementation(async (callback) =>
      callback(tx),
    );
    const result = await createCryptoDonation(data, {
      environment: "production",
      tradeId: "breet-trade",
      status: "completed",
      txHash: "tx",
      address: "wallet",
      cryptoAmount: 15,
      amountUsd: 15,
      rate: 1400,
    });
    expect(result).toEqual(existing);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.breetDeposit.upsert).toHaveBeenCalledTimes(1);
    expect(tx.crypto_donations.create).not.toHaveBeenCalled();
    expect(tx.cause.update).not.toHaveBeenCalled();
    expect(recordEvent).not.toHaveBeenCalled();
    expect(sendDonationReceivedEmail).not.toHaveBeenCalled();
    expect(sendCauseDonationReceiptEmail).not.toHaveBeenCalled();
  });
});
