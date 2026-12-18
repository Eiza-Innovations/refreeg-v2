/** @jest-environment node */
jest.mock("@/lib/prisma", () => ({ prisma: {} }));
jest.mock("@/lib/api/http-client", () => ({ safeFetch: jest.fn() }));
jest.mock("@/lib/payments/breet", () => ({
  getBreetEnv: jest.fn(),
  getBreetHeaders: jest.fn(),
  fetchBreetDepositAssets: jest.fn(),
  parseBreetLabel: jest.fn(),
}));
jest.mock("@/lib/donations/create-crypto-donation", () => ({
  createCryptoDonation: jest.fn(),
}));
import {
  normalizeVerifiedTrade,
  numberOrNull,
  breetEnvironment,
  processBreetTrade,
  assertBreetWithdrawalIdentity,
} from "@/lib/payments/breet-processing";
import { getBreetEnv, getBreetHeaders } from "@/lib/payments/breet";
import { safeFetch } from "@/lib/api/http-client";
import { createCryptoDonation } from "@/lib/donations/create-crypto-donation";
const trade = {
  id: "trade1",
  address: "address1",
  wallet: "wallet1",
  txHash: "tx1",
  cryptoReceived: "15",
  amountReceived: 15,
  rate: 1400,
  asset: "asset1",
  status: "completed",
};
describe("Breet verification", () => {
  it("accepts a linked NGN withdrawal when auto settlement is false", () => {
    const withdrawal = {
      id: "withdrawal1",
      trade: "trade1",
      currency: "ngn",
      meta: { autoSettlement: false },
    };
    expect(() =>
      assertBreetWithdrawalIdentity(withdrawal, "withdrawal1", "trade1"),
    ).not.toThrow();
    expect(() =>
      assertBreetWithdrawalIdentity(withdrawal, "withdrawal1", "other"),
    ).toThrow();
    expect(() =>
      assertBreetWithdrawalIdentity(
        { ...withdrawal, currency: "usd" },
        "withdrawal1",
        "trade1",
      ),
    ).toThrow();
  });
  it("normalizes provider lookup fields", () => {
    expect(normalizeVerifiedTrade(trade)).toMatchObject({
      id: "trade1",
      address: "address1",
      walletId: "wallet1",
      cryptoAmount: 15,
      amountUsd: 15,
      rate: 1400,
    });
  });
  it.each([null, undefined, "", " ", -1, Infinity, NaN, true])(
    "rejects invalid number %s",
    (value) => expect(numberOrNull(value)).toBeNull(),
  );
  it.each([
    { rate: 0 },
    { txHash: "" },
    { wallet: null },
    { cryptoReceived: "NaN" },
  ])("rejects incomplete trade %o", (change) =>
    expect(() => normalizeVerifiedTrade({ ...trade, ...change })).toThrow(),
  );
  it("requires explicit sandbox opt-in", () => {
    const previous = process.env.BREET_ALLOW_SANDBOX;
    delete process.env.BREET_ALLOW_SANDBOX;
    (getBreetEnv as jest.Mock).mockReturnValue("sandbox");
    try {
      expect(() => breetEnvironment()).toThrow();
    } finally {
      if (previous !== undefined) process.env.BREET_ALLOW_SANDBOX = previous;
    }
  });
  it("never credits a donation when verification is unavailable", async () => {
    (getBreetEnv as jest.Mock).mockReturnValue("production");
    (getBreetHeaders as jest.Mock).mockReturnValue({});
    (safeFetch as jest.Mock).mockResolvedValue({ ok: false, status: 503 });
    await expect(processBreetTrade("trade1")).rejects.toThrow(
      "verification unavailable",
    );
    expect(createCryptoDonation).not.toHaveBeenCalled();
  });
});
