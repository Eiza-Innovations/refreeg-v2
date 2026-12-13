/** @jest-environment node */
const mockUpsert = jest.fn();
const mockFindUnique = jest.fn();
const mockUpdate = jest.fn();
const mockCreateMany = jest.fn();
const mockSendEmail = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    paymentIntent: {
      upsert: (...args: unknown[]) => mockUpsert(...args),
      findUnique: (...args: unknown[]) => mockFindUnique(...args),
      update: (...args: unknown[]) => mockUpdate(...args),
    },
    unrecordedPayment: {
      createMany: (...args: unknown[]) => mockCreateMany(...args),
    },
  },
}));

jest.mock("@/actions/wishlists/wishlist-actions", () => ({
  findWishlistPaymentIntent: jest.fn().mockResolvedValue(null),
}));

jest.mock("@/services/mail", () => ({
  sendUnrecordedPaymentAdminNotification: (...args: unknown[]) =>
    mockSendEmail(...args),
}));

import Flutterwave from "@/services/flutterwave";
import Paystack from "@/services/paystack";
import { clearDonorDetails } from "@/lib/payments/payment-intents";
import { PaymentIntentError } from "@/lib/payments/payment-intent-error";
import { processFlutterwaveCharge } from "@/lib/payments/flutterwave-charge-processing";
import { processSuccessfulCharge } from "@/lib/payments/paystack-charge-processing";
import { flagUnrecordedPayment } from "@/lib/payments/unrecorded-payments";

const intent = { cause_id: "cause-1", amount: 20000, tip_amount: 0 };

const stubVerify = (metadata: unknown) =>
  jest.spyOn(Paystack.api, "get").mockResolvedValue({
    data: { data: { status: "success", amount: 2081300, metadata } },
  });

describe("payment intent fallback", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSendEmail.mockResolvedValue(undefined);
  });

  it.each([
    [{ referrer: "https://standard.paystack.co/" }],
    [""],
    [null],
    ['{"referrer":"x"}'],
  ])("restores our metadata when Paystack returns %p", async (metadata) => {
    stubVerify(metadata);
    mockFindUnique.mockResolvedValue({ metadata: intent });

    const transaction = await Paystack.verifyTransactionFull("ref_1");

    expect(transaction.metadata).toMatchObject(intent);
  });

  it("saves the intent before returning the checkout URL", async () => {
    jest.spyOn(Paystack.api, "post").mockResolvedValue({
      data: { data: { authorization_url: "u", reference: "ref_2" } },
    });
    mockUpsert.mockRejectedValue(new Error("db down"));

    await expect(
      Paystack.initializeTransaction({
        amount: 20000,
        email: "donor@example.com",
        causeId: "cause-1",
        callbackUrl: "https://refreeg.com/x",
      } as Parameters<typeof Paystack.initializeTransaction>[0]),
    ).rejects.toBeInstanceOf(PaymentIntentError);
  });

  it("saves a direct charge intent before money can move", async () => {
    const post = jest
      .spyOn(Paystack.api, "post")
      .mockResolvedValue({ data: { data: {} } });
    mockUpsert.mockResolvedValue({});

    await Paystack.charge({ amount: 100, metadata: intent });

    const reference = mockUpsert.mock.calls[0][0].where.reference;
    expect(post).toHaveBeenCalledWith(
      "/charge",
      expect.objectContaining({ reference }),
    );
    expect(mockUpsert.mock.invocationCallOrder[0]).toBeLessThan(
      post.mock.invocationCallOrder[0],
    );
  });

  const payment = {
    reference: "ref_3",
    provider: "paystack" as const,
    reason: "missing_cause_id",
    amount: 20813,
  };

  it("emails admins once per reference", async () => {
    mockCreateMany.mockResolvedValueOnce({ count: 1 });
    mockCreateMany.mockResolvedValueOnce({ count: 0 });

    await flagUnrecordedPayment(payment);
    await flagUnrecordedPayment(payment);

    expect(mockSendEmail).toHaveBeenCalledTimes(1);
  });

  it.each(["not_success", "not_successful", "not_scheduled"])(
    "does not flag %s",
    async (reason) => {
      await flagUnrecordedPayment({ ...payment, reason });

      expect(mockCreateMany).not.toHaveBeenCalled();
    },
  );

  it("restores our metadata on a Flutterwave transaction", async () => {
    jest.spyOn(Flutterwave.api, "get").mockResolvedValue({
      data: { data: { tx_ref: "flw_1", meta: null } },
    });
    mockFindUnique.mockResolvedValue({ metadata: intent });

    const transaction = await Flutterwave.verifyByReferenceFull("flw_1");

    expect(transaction?.meta).toMatchObject(intent);
  });

  it.each([
    [
      "paystack",
      () =>
        processSuccessfulCharge("ref_4", { status: "success", amount: 100 }),
    ],
    [
      "flutterwave",
      () =>
        processFlutterwaveCharge({
          txRef: "ref_4",
          verifiedTransaction: {
            status: "successful",
            tx_ref: "ref_4",
            currency: "NGN",
            amount: 1,
          },
        }),
    ],
  ])("flags a paid %s charge it cannot record", async (provider, process) => {
    mockFindUnique.mockResolvedValue(null);
    mockCreateMany.mockResolvedValue({ count: 1 });

    const result = await process();

    expect(result.ok).toBe(false);
    expect(mockCreateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [expect.objectContaining({ reference: "ref_4", provider })],
      }),
    );
  });

  it("clears donor details but keeps what routes the money", async () => {
    mockFindUnique.mockResolvedValue({
      metadata: {
        ...intent,
        email: "donor@example.com",
        customer_name: "Donor",
        message: "hi",
      },
    });

    await clearDonorDetails("ref_5");

    expect(mockUpdate).toHaveBeenCalledWith({
      where: { reference: "ref_5" },
      data: { metadata: intent },
    });
  });

  it("does not fail a recorded charge when clearing fails", async () => {
    mockFindUnique.mockRejectedValue(new Error("db down"));

    await expect(clearDonorDetails("ref_6")).resolves.toBeUndefined();
  });
});
