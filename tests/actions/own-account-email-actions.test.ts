/**
 * @jest-environment node
 */
jest.mock("@/actions/users/auth-actions", () => ({
  getCurrentUser: jest.fn(),
}));
jest.mock("@/services/mail", () => ({
  sendCauseUnderReviewEmail: jest.fn(),
  sendBankAccountAddedEmail: jest.fn(),
}));

import { readFileSync } from "fs";
import { getCurrentUser } from "@/actions/users/auth-actions";
import * as mail from "@/services/mail";
import {
  sendBankAccountAddedEmail,
  sendCauseUnderReviewEmail,
} from "@/actions/mail/own-account-email-actions";

const mockUser = getCurrentUser as jest.Mock;

beforeEach(() => jest.clearAllMocks());

describe("own account email actions", () => {
  it("send nothing for a signed-out caller", async () => {
    mockUser.mockResolvedValue(null);

    await sendBankAccountAddedEmail({
      bankName: "B",
      accountNumber: "1",
      accountName: "A",
    });

    expect(mail.sendBankAccountAddedEmail).not.toHaveBeenCalled();
  });

  it("ignore a recipient supplied by the caller", async () => {
    mockUser.mockResolvedValue({ id: "user-1" });

    await sendCauseUnderReviewEmail({
      causeName: "Water",
      dashboardUrl: "/dashboard",
      userEmail: "victim@example.com",
    } as never);

    expect(
      (mail.sendCauseUnderReviewEmail as jest.Mock).mock.calls[0][0],
    ).not.toHaveProperty("userEmail");
  });

  it("keep the mail service off the browser-callable surface", () => {
    expect(readFileSync("services/mail.ts", "utf-8")).not.toMatch(
      /^"use server"/m,
    );
  });
});
