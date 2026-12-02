/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { GET, POST } from "@/app/api/mail/unsubscribe/route";
import {
  isValidUnsubscribeToken,
  unsubscribeUrl,
} from "@/lib/email/unsubscribe-token";

jest.mock("@/lib/prisma", () => ({
  prisma: { user: { updateMany: jest.fn() } },
}));

process.env.UNSUBSCRIBE_SECRET = "test-secret";

const updateMany = (prisma as unknown as { user: { updateMany: jest.Mock } })
  .user.updateMany;
const USER = "6f1c2a7e-1b2c-4d3e-8f9a-0b1c2d3e4f5a";
let ip = 0;

const request = (
  query: string,
  init: { method?: string; body?: string; form?: boolean } = {},
) =>
  new NextRequest(`https://apps.refreeg.com/api/mail/unsubscribe?${query}`, {
    method: init.method ?? "POST",
    body: init.body,
    headers: {
      // A new client per request so the rate limiter stays out of the way.
      "x-simulated-client-ip": `10.0.0.${++ip}`,
      ...(init.body
        ? { "content-type": "application/x-www-form-urlencoded" }
        : {}),
    },
  });

const tokenFor = (id: string) =>
  new URL(unsubscribeUrl(id)).searchParams.get("t") as string;
const valid = `u=${USER}&t=${tokenFor(USER)}`;

beforeEach(() => updateMany.mockResolvedValue({ count: 1 }));

describe("unsubscribe token", () => {
  it("accepts its own token and nothing else", () => {
    expect(isValidUnsubscribeToken(USER, tokenFor(USER))).toBe(true);
    expect(isValidUnsubscribeToken(USER, "forged")).toBe(false);
    expect(isValidUnsubscribeToken(USER, tokenFor("someone-else"))).toBe(false);
  });

  it("builds a link to the unsubscribe route", () => {
    expect(unsubscribeUrl(USER)).toMatch(
      new RegExp(`/api/mail/unsubscribe\\?u=${USER}&t=`),
    );
  });
});

describe("GET /api/mail/unsubscribe", () => {
  it("only leads to the confirmation page, so link scanners change nothing", () => {
    const response = GET(request(valid, { method: "GET" }));
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toMatch(/\/unsubscribe\?u=/);
    expect(updateMany).not.toHaveBeenCalled();
  });
});

describe("POST /api/mail/unsubscribe", () => {
  it("handles the one-click unsubscribe mail apps send", async () => {
    const response = await POST(
      request(valid, { body: "List-Unsubscribe=One-Click" }),
    );
    expect(response.status).toBe(200);
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: USER },
      data: {
        marketing_emails: false,
        marketing_emails_updated_at: expect.any(Date),
      },
    });
  });

  it("resubscribes from the page and redirects back with the result", async () => {
    const response = await POST(request(valid, { body: "action=resubscribe" }));
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toContain("done=resubscribed");
    expect(updateMany.mock.calls[0][0].data.marketing_emails).toBe(true);
  });

  it("rejects a forged or missing token", async () => {
    for (const query of [`u=${USER}&t=forged`, `u=${USER}`, "u=x&t=y"]) {
      const response = await POST(request(query));
      expect(response.status).toBe(400);
    }
    expect(updateMany).not.toHaveBeenCalled();
  });

  it("says so when the account is gone", async () => {
    updateMany.mockResolvedValue({ count: 0 });
    expect((await POST(request(valid))).status).toBe(404);
  });
});
