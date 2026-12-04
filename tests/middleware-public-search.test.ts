/**
 * @jest-environment node
 */
// Run the real middleware callback as a signed-out visitor.
jest.mock("@/lib/auth/auth", () => ({
  auth: (handler: (req: object) => unknown) => (req: object) =>
    handler(Object.assign(req, { auth: null })),
}));

import { NextRequest, type NextFetchEvent } from "next/server";
import middleware from "@/middleware";

const statusFor = async (path: string) => {
  const res = await middleware(
    new NextRequest(`https://www.refreeg.com${path}`),
    {} as NextFetchEvent,
  );
  return res?.status;
};

describe("signed-out API access", () => {
  it("allows the public search route", async () => {
    expect(await statusFor("/api/search?q=water")).toBe(200);
  });

  it.each(["/api/search-admin", "/api/search/private", "/api/comments/1"])(
    "still rejects %s",
    async (path) => {
      expect(await statusFor(path)).toBe(401);
    },
  );
});
