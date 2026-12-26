/** @jest-environment node */
import Paystack from "@/services/paystack";

jest.mock("@/lib/money-wallet/config", () => ({
  settlesToWallet: (causeId?: string) => Boolean(causeId),
}));
jest.mock("@/lib/utils", () => ({
  ...jest.requireActual("@/lib/utils"),
  getBaseURL: jest.fn().mockResolvedValue("http://localhost:3000"),
}));

const post = jest
  .spyOn(Paystack.api, "post")
  .mockResolvedValue({ data: { data: {} } });

const base = { email: "d@test.local", amount: 1000, full_name: "D" };

describe("charges owed to the creator wallet", () => {
  beforeEach(() => post.mockClear());

  it("does not split a campaign charge and marks it for the wallet", async () => {
    await Paystack.initializeTransaction({
      ...base,
      causeId: "cause",
      subaccounts: [{ subaccount: "ACCT_x", share: 100000 }],
    } as never);
    const body = post.mock.calls[0][1] as Record<string, any>;
    expect(body.subaccount).toBeUndefined();
    expect(body.metadata.settlement).toBe("wallet");
  });

  it("leaves a wishlist charge split as before", async () => {
    await Paystack.initializeTransaction({
      ...base,
      wishlistItemId: "item",
      subaccounts: [{ subaccount: "ACCT_x", share: 100000 }],
    } as never);
    const body = post.mock.calls[0][1] as Record<string, any>;
    expect(body.subaccount).toBe("ACCT_x");
    expect(body.metadata.settlement).toBeUndefined();
  });
});
