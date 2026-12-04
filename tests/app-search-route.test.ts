/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";
import { GET } from "@/app/api/search/route";
import { searchDiscover } from "@/actions/causes/discover-actions";

jest.mock("@/actions/causes/discover-actions", () => ({
  searchDiscover: jest.fn().mockResolvedValue({ totalCount: 0 }),
}));

const search = (ip: string) =>
  GET(
    new NextRequest("https://www.refreeg.com/api/search?q=water", {
      headers: { "x-real-ip": ip },
    }),
  );

describe("GET /api/search", () => {
  it("limits one visitor without blocking others", async () => {
    for (let call = 0; call < 120; call++) await search("10.0.0.1");

    expect((await search("10.0.0.1")).status).toBe(429);
    expect((await search("10.0.0.2")).status).toBe(200);
    expect(searchDiscover).toHaveBeenCalledTimes(121);
  });
});
