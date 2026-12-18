/**
 * @jest-environment node
 */
jest.mock("@/lib/auth/admin-auth", () => ({
  isAdmin: jest.fn(),
  requireAdmin: jest.fn(),
  requireAdminOrManager: jest.fn(),
}));
jest.mock("@/lib/auth/admin-action-code", () => ({
  consumeAdminActionCode: jest.fn(),
  issueAdminActionCode: jest.fn(),
}));
jest.mock("@/lib/admin/activity-log", () => ({ logAdminActivity: jest.fn() }));
jest.mock("@/lib/rewards/eiza-supply", () => ({
  getEizaSupplyTotals: jest.fn(),
}));
jest.mock("@/services/mail", () => ({
  sendAdminActionCodeEmail: jest.fn(),
  sendEizaSupplyRequestedEmail: jest.fn(),
}));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    eizaSupplyRequest: {
      create: jest.fn(),
      findFirst: jest.fn(),
      updateMany: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

import { isAdmin, requireAdmin } from "@/lib/auth/admin-auth";
import { consumeAdminActionCode } from "@/lib/auth/admin-action-code";
import { getEizaSupplyTotals } from "@/lib/rewards/eiza-supply";
import { prisma } from "@/lib/prisma";
import { sendEizaSupplyRequestedEmail } from "@/services/mail";
import {
  approveEizaSupplyChange,
  rejectEizaSupplyChange,
  requestEizaSupplyChange,
} from "@/actions/admin/eiza-supply-actions";

const ME = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const REQUEST = "33333333-3333-4333-8333-333333333333";

const totals = {
  totalSupply: 100_000_000,
  inCirculation: 61_420_300,
  burnedToDate: 4_200_000,
  holders: 48_512,
};

const mintInput = {
  action: "mint" as const,
  amount: 5_000_000,
  pool: "rewards_pool" as const,
  reason: "Q4 ambassador rewards",
  approverId: OTHER,
  code: "482913",
};

const supply = prisma.eizaSupplyRequest as unknown as Record<string, jest.Mock>;

describe("EIZA supply actions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (requireAdmin as jest.Mock).mockResolvedValue({ id: ME });
    (isAdmin as jest.Mock).mockResolvedValue(true);
    (consumeAdminActionCode as jest.Mock).mockResolvedValue(null);
    (getEizaSupplyTotals as jest.Mock).mockResolvedValue(totals);
    (prisma.$transaction as jest.Mock).mockImplementation((run) =>
      run({ ...prisma, $executeRaw: jest.fn() }),
    );
  });

  describe("requestEizaSupplyChange", () => {
    it("refuses managers", async () => {
      (requireAdmin as jest.Mock).mockRejectedValue(new Error("no"));
      const result = await requestEizaSupplyChange(mintInput);
      expect(result).toEqual({
        success: false,
        error: "Only admins can do this",
      });
      expect(supply.create).not.toHaveBeenCalled();
    });

    it("refuses naming yourself as second approver", async () => {
      const result = await requestEizaSupplyChange({
        ...mintInput,
        approverId: ME,
      });
      expect(result.error).toBe("Choose someone else to approve");
    });

    it("refuses a mint past the cap before spending the code", async () => {
      const result = await requestEizaSupplyChange({
        ...mintInput,
        amount: 150_000_001,
      });
      expect(result.error).toBe("Minting this would pass the 250,000,000 cap");
      expect(consumeAdminActionCode).not.toHaveBeenCalled();
    });

    it("refuses a wrong code", async () => {
      (consumeAdminActionCode as jest.Mock).mockResolvedValue(
        "That code is wrong.",
      );
      const result = await requestEizaSupplyChange(mintInput);
      expect(result.error).toBe("That code is wrong.");
      expect(supply.create).not.toHaveBeenCalled();
    });

    it("saves a pending request and emails the approver", async () => {
      supply.create.mockResolvedValue({
        requestedBy: { fullName: "Kemi Adebayo", email: "kemi@example.com" },
        approver: { fullName: "Dickson Nsofor", email: "dickson@example.com" },
      });
      const result = await requestEizaSupplyChange(mintInput);

      expect(result).toEqual({ success: true });
      expect(supply.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "mint",
            amount: 5_000_000,
            requestedById: ME,
            approverId: OTHER,
          }),
        }),
      );
      expect(sendEizaSupplyRequestedEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          email: "dickson@example.com",
          amount: "5,000,000",
          totalAfter: "105,000,000",
        }),
      );
    });
  });

  describe("approveEizaSupplyChange", () => {
    it("only finds requests that name the viewer and someone else requested", async () => {
      supply.findFirst.mockResolvedValue(null);
      const result = await approveEizaSupplyChange({
        requestId: REQUEST,
        code: "482913",
      });

      expect(result.error).toBe("This request isn't waiting for you");
      expect(supply.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: REQUEST,
            status: "pending",
            approverId: ME,
            requestedById: { not: ME },
          },
        }),
      );
      expect(supply.updateMany).not.toHaveBeenCalled();
    });

    it("rechecks the treasury at approval time", async () => {
      supply.findFirst.mockResolvedValue({
        action: "burn",
        amount: 40_000_000,
      });
      const result = await approveEizaSupplyChange({
        requestId: REQUEST,
        code: "482913",
      });
      expect(result.error).toBe(
        "Only 38,579,700 EIZA is in the treasury to burn",
      );
      expect(supply.updateMany).not.toHaveBeenCalled();
    });

    it("approves a valid request", async () => {
      supply.findFirst.mockResolvedValue({ action: "mint", amount: 5_000_000 });
      supply.updateMany.mockResolvedValue({ count: 1 });
      const result = await approveEizaSupplyChange({
        requestId: REQUEST,
        code: "482913",
      });
      expect(result).toEqual({ success: true });
      expect(supply.updateMany).toHaveBeenCalledWith({
        where: { id: REQUEST, status: "pending", approverId: ME },
        data: { status: "approved", decidedAt: expect.any(Date) },
      });
    });
  });

  describe("rejectEizaSupplyChange", () => {
    it("rejects only pending requests that name the viewer", async () => {
      supply.updateMany.mockResolvedValue({ count: 1 });
      const result = await rejectEizaSupplyChange(REQUEST);
      expect(result).toEqual({ success: true });
      expect(supply.updateMany).toHaveBeenCalledWith({
        where: { id: REQUEST, status: "pending", approverId: ME },
        data: { status: "rejected", decidedAt: expect.any(Date) },
      });
    });

    it("says so when the request isn't the viewer's", async () => {
      supply.updateMany.mockResolvedValue({ count: 0 });
      const result = await rejectEizaSupplyChange(REQUEST);
      expect(result.error).toBe("This request isn't waiting for you");
    });
  });
});
