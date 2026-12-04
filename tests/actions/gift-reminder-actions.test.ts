/**
 * @jest-environment node
 */
jest.mock("next/headers", () => ({ headers: jest.fn() }));
jest.mock("@/lib/prisma", () => ({
  prisma: { wishlists: { findFirst: jest.fn() } },
}));
jest.mock("@/services/mail", () => ({
  sendWishlistGiftReminderEmail: jest.fn(),
}));

import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import * as mail from "@/services/mail";
import { sendWishlistGiftReminderEmail } from "@/actions/mail/gift-reminder-actions";

const findFirst = (prisma as any).wishlists.findFirst as jest.Mock;
const send = mail.sendWishlistGiftReminderEmail as jest.Mock;
let visitor = 0;
const attempt = (email: string) => ({
  email,
  giverName: "Visit evil.example now",
  itemName: "Laptop",
  wishlistTitle: "Fake title",
  wishlistUrl: "https://evil.example/ada/w/school",
  attemptedAt: new Date().toISOString(),
});

beforeEach(() => {
  jest.clearAllMocks();
  visitor += 1;
  (headers as jest.Mock).mockResolvedValue(
    new Headers({ "x-real-ip": `10.0.1.${visitor}` }),
  );
  findFirst.mockResolvedValue({
    title: "School",
    items: [{ name: "Laptop" }],
  });
});

describe("sendWishlistGiftReminderEmail", () => {
  it("uses stored wording and our own link", async () => {
    await sendWishlistGiftReminderEmail(attempt("a@test.com"));

    const sent = send.mock.calls[0][0];
    expect(sent.wishlistTitle).toBe("School");
    expect(sent.giverName).toBe("");
    expect(sent.wishlistUrl).not.toContain("evil.example");
    expect(sent.wishlistUrl).toMatch(/\/ada\/w\/school$/);
  });

  it("sends nothing for a wishlist that does not exist", async () => {
    findFirst.mockResolvedValue(null);

    await sendWishlistGiftReminderEmail(attempt("b@test.com"));

    expect(send).not.toHaveBeenCalled();
  });

  it("mails one address once a day", async () => {
    await sendWishlistGiftReminderEmail(attempt("c@test.com"));
    await sendWishlistGiftReminderEmail(attempt("C@test.com"));

    expect(send).toHaveBeenCalledTimes(1);
  });
});
