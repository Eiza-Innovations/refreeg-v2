/** @jest-environment node */
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import Paystack from "@/services/paystack";
import { processSuccessfulCharge } from "@/lib/payments/paystack-charge-processing";
import { releaseSettledDonations } from "@/lib/money-wallet/release";
import { withdrawFromWallet } from "@/lib/money-wallet/withdraw";
import { reconcileWithdrawals } from "@/lib/money-wallet/settle-withdrawal";
import { getWalletSummary } from "@/lib/money-wallet/get-wallet";
import { issueAdminActionCode } from "@/lib/auth/admin-action-code";
import { calculatePaymentBreakdown } from "@/lib/payments/fee-breakdown";
import { POST } from "@/app/api/webhooks/paystack/route";

jest.mock("@/lib/auth/auth", () => ({ auth: jest.fn() }));
jest.mock("@/services/mail", () => new Proxy({}, { get: () => jest.fn() }));
jest.mock("@/lib/donations/donation-effects", () => ({
  runDonationEffects: jest.fn(),
}));
jest.mock("@/lib/causes/live-announcements", () => ({
  revalidateLiveAnnouncements: jest.fn(),
}));
jest.mock("@/lib/notifications/web-push-events", () => ({
  recordCampaignFunding: jest.fn(),
}));
jest.mock("@/lib/causes/proof-milestones", () => ({
  syncMilestoneRequirementsSafely: jest.fn(),
}));

const webhook = (event: string, reference: string) => {
  const body = JSON.stringify({ event, data: { reference } });
  const signature = crypto
    .createHmac("sha512", process.env.PAYSTACK_SECRET_KEY!)
    .update(body)
    .digest("hex");
  return POST(
    new Request("http://x", {
      method: "POST",
      body,
      headers: { "x-paystack-signature": signature },
    }),
  );
};
const code = async (userId: string) => {
  await prisma.adminActionCode.deleteMany({ where: { userId } });
  return ((await issueAdminActionCode(userId)) as { code: string }).code;
};

it("donation to wallet to bank, with failures returned", async () => {
  expect(process.env.DATABASE_URL).toContain("127.0.0.1:5439");
  const user = await prisma.user.create({
    data: {
      email: "w@test.local",
      bankName: "GTBank",
      accountNumber: "0123450142",
    } as never,
  });
  await prisma.kyc_verifications.create({
    data: {
      user_id: user.id,
      status: "approved",
      document_type: "nin",
      document_url: "x",
    } as never,
  });
  const cause = await prisma.cause.create({
    data: {
      userId: user.id,
      title: "Borehole",
      status: "approved",
      goal: 100000,
      category: "health",
    } as never,
  });

  const total = calculatePaymentBreakdown({
    amount: 10000,
    provider: "paystack",
  }).totalCharge;
  const tx = {
    status: "success",
    currency: "NGN",
    amount: Math.round(total * 100),
    metadata: {
      fee_policy: "independent-v1",
      settlement: "wallet",
      cause_id: cause.id,
      amount: 10000,
      email: "d@test.local",
      customer_name: "D",
    },
  } as never;
  await processSuccessfulCharge("ref1", tx);
  await processSuccessfulCharge("ref1", tx);
  expect((await getWalletSummary(user.id)).pendingKobo).toBe(1_000_000);

  await releaseSettledDonations(user.id);
  await releaseSettledDonations(user.id);
  expect((await getWalletSummary(user.id)).availableKobo).toBe(1_000_000);

  jest
    .spyOn(Paystack, "listBanks")
    .mockResolvedValue([{ name: "GTBank", code: "058" }]);
  jest.spyOn(Paystack, "createTransferRecipient").mockResolvedValue("RCP_x");
  const send = jest
    .spyOn(Paystack, "initiateTransfer")
    .mockResolvedValue({ status: "pending" });
  const balance = async () => (await getWalletSummary(user.id)).availableKobo;

  expect(
    (await withdrawFromWallet(user.id, { amountNaira: 4000, code: "000000" }))
      .success,
  ).toBe(false);
  expect(await balance()).toBe(1_000_000);

  expect(
    await withdrawFromWallet(user.id, {
      amountNaira: 4000,
      code: await code(user.id),
    }),
  ).toEqual({ success: true });
  expect(send.mock.calls[0][0].amountKobo).toBe(380_000);
  expect(await balance()).toBe(600_000);

  const first = send.mock.calls[0][0].reference;
  await webhook("transfer.failed", first);
  await webhook("transfer.failed", first);
  expect(await balance()).toBe(1_000_000);

  send.mockRejectedValueOnce({ response: { status: 400 } });
  expect(
    (
      await withdrawFromWallet(user.id, {
        amountNaira: 4000,
        code: await code(user.id),
      })
    ).success,
  ).toBe(false);
  expect(await balance()).toBe(1_000_000);

  send.mockRejectedValueOnce(new Error("timeout"));
  expect(
    (
      await withdrawFromWallet(user.id, {
        amountNaira: 4000,
        code: await code(user.id),
      })
    ).success,
  ).toBe(true);
  expect(await balance()).toBe(600_000);
  await prisma.withdrawal.updateMany({
    where: { status: "pending" },
    data: { createdAt: new Date(Date.now() - 120_000) },
  });
  jest
    .spyOn(Paystack, "verifyTransfer")
    .mockResolvedValue({ status: "success" });
  await reconcileWithdrawals(user.id);
  expect(
    (await prisma.withdrawal.findMany({ where: { status: "success" } })).length,
  ).toBe(1);
  expect(await balance()).toBe(600_000);
  await prisma.$disconnect();
});
