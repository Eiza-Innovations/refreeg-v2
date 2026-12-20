import Flutterwave from "@/services/flutterwave";
import { prisma } from "@/lib/prisma";
import { saveForeignPayoutAccount } from "@/lib/users/foreign-payout";

jest.mock("@/services/flutterwave", () => ({
  __esModule: true,
  default: {
    listBanks: jest.fn(),
    listBankBranches: jest.fn(),
    createSubaccount: jest.fn(),
  },
}));
jest.mock("@/lib/prisma", () => ({ prisma: { user: { update: jest.fn() } } }));
jest.mock("@/lib/users/profile-core", () => ({
  mapPrismaToProfile: (user: unknown) => user,
}));

const flutterwave = Flutterwave as jest.Mocked<typeof Flutterwave>;
const update = prisma.user.update as jest.Mock;

const input = {
  userId: "user-1",
  country: "UG",
  accountNumber: "9030001234567",
  accountName: "Test Creator",
  bankCode: "UG-BANK",
  branchCode: "UG-BRANCH",
};

describe("saveForeignPayoutAccount", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    flutterwave.listBanks.mockResolvedValue([
      { id: 7, name: "Stanbic Bank", code: "UG-BANK" },
    ]);
    flutterwave.listBankBranches.mockResolvedValue([
      { name: "Kampala", code: "UG-BRANCH" },
    ]);
    flutterwave.createSubaccount.mockResolvedValue({
      subaccount_id: "RS_UG",
      account_number: input.accountNumber,
    });
    update.mockImplementation(({ data }) => Promise.resolve(data));
  });

  it("saves the account with its Flutterwave subaccount and no Paystack code", async () => {
    const result = await saveForeignPayoutAccount(input);

    expect(flutterwave.createSubaccount).toHaveBeenCalledWith(
      expect.objectContaining({ country: "UG", branch_code: "UG-BRANCH" }),
    );
    expect(result.profile).toEqual(
      expect.objectContaining({
        bankName: "Stanbic Bank",
        payoutCountry: "UG",
        flutterwaveSubAccountId: "RS_UG",
        subAccountCode: null,
      }),
    );
  });

  it("writes nothing when Flutterwave rejects the subaccount", async () => {
    flutterwave.createSubaccount.mockRejectedValue(new Error("rejected"));

    await expect(saveForeignPayoutAccount(input)).rejects.toThrow("rejected");
    expect(update).not.toHaveBeenCalled();
  });

  it.each([
    ["country", { country: "US" }],
    ["account number", { accountNumber: "12" }],
    ["bank", { bankCode: "NOPE" }],
    ["branch", { branchCode: undefined }],
  ])("rejects a bad %s", async (_field, override) => {
    const result = await saveForeignPayoutAccount({ ...input, ...override });

    expect(result.error).toBeDefined();
    expect(flutterwave.createSubaccount).not.toHaveBeenCalled();
  });
});
