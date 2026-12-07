/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import Handlebars from "handlebars";
import { sendMail, sendKycSubmissionAdminNotification } from "@/services/mail";
import { isTemplateEnabled } from "@/lib/email/triggers";

const mockTransportSend = jest.fn();

jest.mock("nodemailer", () => ({
  __esModule: true,
  default: {
    createTransport: () => ({
      sendMail: (...args: unknown[]) => mockTransportSend(...args),
    }),
  },
}));
jest.mock("next/headers", () => ({ headers: jest.fn() }));
jest.mock("@/lib/api/client-ip", () => ({ getClientIp: jest.fn() }));
jest.mock("@/actions/users/auth-actions", () => ({
  getCurrentUser: jest.fn(),
}));
jest.mock("@/actions/users/profile-actions", () => ({ getProfile: jest.fn() }));
jest.mock("@/lib/email/triggers", () => ({ isTemplateEnabled: jest.fn() }));

jest.mock("@/lib/auth/admin-auth", () => ({ getAdminEmails: jest.fn() }));
import { getAdminEmails } from "@/lib/auth/admin-auth";

const mockEnabled = isTemplateEnabled as jest.Mock;

const mail = (templateName: string) => ({
  to: "user@x.com",
  subject: "Subject",
  templateName,
  context: { userName: "Ada", currentYear: 2026 },
});

beforeEach(() => {
  mockEnabled.mockResolvedValue(true);
  mockTransportSend.mockResolvedValue({ messageId: "m1" });
});

describe("sendMail and the Triggers switches", () => {
  it("sends normally while the event is on", async () => {
    expect(await sendMail(mail("welcome-email"))).toEqual({
      success: true,
      messageId: "m1",
    });
    expect(mockEnabled).toHaveBeenCalledWith("welcome-email");
    expect(mockTransportSend).toHaveBeenCalledTimes(1);
  });

  it("skips, without error and without sending, when the event is off", async () => {
    mockEnabled.mockResolvedValue(false);
    expect(await sendMail(mail("proof-update-published"))).toEqual({
      success: true,
      skipped: true,
    });
    expect(mockTransportSend).not.toHaveBeenCalled();
  });

  it("sends announcements as Salim from RefreeG at hello@", async () => {
    await sendMail(mail("announcement"));
    expect(mockTransportSend.mock.calls[0][0].from).toBe(
      '"Salim from RefreeG" <hello@refreeg.com>',
    );
  });

  it("sends receipts and money alerts from noreply@", async () => {
    for (const template of [
      "wishlist-gift-receipt",
      "cause-donation-receipt",
      "donation-received",
      "wishlist-contribution-received",
    ]) {
      await sendMail(mail(template));
    }
    const senders = mockTransportSend.mock.calls.map(
      (call) => (call[0] as { from: string }).from,
    );
    expect(senders).toEqual([
      "noreply@refreeg.com",
      "noreply@refreeg.com",
      "noreply@refreeg.com",
      "noreply@refreeg.com",
    ]);
  });

  it("does not leave the 10 second timeout running after a send", async () => {
    jest.useFakeTimers();
    try {
      await sendMail(mail("welcome-email"));
      expect(jest.getTimerCount()).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });

  it("gives up with a failure when the mail server never answers", async () => {
    jest.useFakeTimers();
    const error = jest.spyOn(console, "error").mockImplementation(() => {});
    try {
      mockTransportSend.mockReturnValue(new Promise(() => {}));
      const pending = sendMail(mail("welcome-email"));
      await jest.advanceTimersByTimeAsync(10_000);
      expect((await pending).success).toBe(false);
    } finally {
      error.mockRestore();
      jest.useRealTimers();
    }
  });

  it("still reports a send failure as before", async () => {
    const error = jest.spyOn(console, "error").mockImplementation(() => {});
    mockTransportSend.mockRejectedValue(new Error("smtp down"));
    const result = await sendMail(mail("welcome-email"));
    expect(result.success).toBe(false);
    error.mockRestore();
  });
});

describe("announcement template", () => {
  const render = (context: Record<string, unknown>) =>
    Handlebars.compile(
      fs.readFileSync(
        path.join(process.cwd(), "services", "templates", "announcement.html"),
        "utf-8",
      ),
    )(context);

  const base = {
    title: "Proof of delivery is now required",
    blocks: [
      { heading: "Heading text" },
      { lines: ["First paragraph.", "Second line."] },
      {
        image: {
          src: "https://www.refreeg.com/api/s3/image?key=a",
          alt: "Volunteers",
          href: null,
        },
      },
      {
        button: {
          label: "Open campaigns",
          url: "https://www.refreeg.com/dashboard/causes",
        },
      },
      { button: { label: "Read the blog", url: "https://blog.refreeg.com" } },
    ],
    unsubscribeUrl: "https://www.refreeg.com/api/mail/unsubscribe?u=1&t=2",
    currentYear: 2026,
  };

  it("renders every block in order", () => {
    const html = render(base);
    const order = [
      "Heading text",
      "First paragraph.<br />Second line.",
      'alt="Volunteers"',
      ">Open campaigns</a",
      ">Read the blog</a",
    ].map((part) => html.indexOf(part));
    expect(order.every((at) => at > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("gives each button its own link and adds the unsubscribe link", () => {
    const html = render(base);
    expect(html).toContain('href="https://blog.refreeg.com"');
    expect(html).toMatch(
      /href="https:\/\/www\.refreeg\.com\/api\/mail\/unsubscribe/,
    );
    expect(html).toContain("Unsubscribe");
  });

  it("only wraps an image in a link when it has one", () => {
    expect(render(base)).not.toContain('<a href="" target="_blank"');
    const linked = render({
      ...base,
      blocks: [
        { image: { src: "https://x/i.png", alt: "A", href: "https://x/go" } },
      ],
    });
    expect(linked).toContain('href="https://x/go"');
  });

  it("escapes markup an admin types, so it cannot inject HTML", () => {
    const html = render({
      ...base,
      title: "<script>alert(1)</script>",
      blocks: [{ lines: ['<img src=x onerror="alert(1)">'] }],
    });
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;script&gt;");
  });
});

describe("KYC admin notification delivery", () => {
  it("counts failures and sends each unique recipient once without timeout retries", async () => {
    jest
      .mocked(getAdminEmails)
      .mockResolvedValue([
        "admin@example.com",
        "admin@example.com",
        "other@example.com",
      ]);
    mockTransportSend
      .mockRejectedValueOnce(new Error("SMTP failed"))
      .mockResolvedValueOnce({ messageId: "m2" });
    expect(
      await sendKycSubmissionAdminNotification(
        "user@example.com",
        "Ada",
        "u1",
        "https://www.refreeg.com/dashboard/admin/users/kyc/u1",
      ),
    ).toEqual({ success: true, sent: 1, failed: 1 });
    expect(mockTransportSend).toHaveBeenCalledTimes(2);
  });

  it("does not count a disabled email template as delivered", async () => {
    jest.mocked(getAdminEmails).mockResolvedValue(["admin@example.com"]);
    mockEnabled.mockResolvedValue(false);
    expect(
      await sendKycSubmissionAdminNotification(
        "user@example.com",
        "Ada",
        "u1",
        "https://www.refreeg.com/dashboard/admin/users/kyc/u1",
      ),
    ).toEqual({ success: false, sent: 0, failed: 1 });
    expect(mockTransportSend).not.toHaveBeenCalled();
  });
});
