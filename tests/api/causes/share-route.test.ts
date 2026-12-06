/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";
import { POST } from "@/app/api/causes/[id]/share/route";
import { recordCauseShare } from "@/lib/causes/record-cause-share";

jest.mock("@/lib/causes/record-cause-share", () => ({
  recordCauseShare: jest.fn(),
}));

const VALID_UUID = "550e8400-e29b-41d4-a716-446655440000";
const record = recordCauseShare as jest.Mock;

const call = (id: string, ip = "10.0.0.1") =>
  POST(
    new NextRequest(`http://localhost/api/causes/${id}/share`, {
      method: "POST",
      headers: { "x-forwarded-for": ip },
    }),
    { params: Promise.resolve({ id }) },
  );

describe("POST /api/causes/[id]/share", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    record.mockResolvedValue(undefined);
  });

  it("counts the share for a valid campaign id", async () => {
    const res = await call(VALID_UUID, "10.0.0.2");
    expect(res.status).toBe(204);
    expect(record).toHaveBeenCalledWith(VALID_UUID);
  });

  it("rejects an id that is not a uuid without touching the database", async () => {
    const res = await call("not-a-uuid", "10.0.0.3");
    expect(res.status).toBe(400);
    expect(record).not.toHaveBeenCalled();
  });

  it("returns 500 when the share cannot be recorded", async () => {
    record.mockRejectedValueOnce(new Error("db down"));
    const res = await call(VALID_UUID, "10.0.0.4");
    expect(res.status).toBe(500);
  });

  it("limits one client to 10 shares a minute", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      statuses.push((await call(VALID_UUID, "10.0.0.5")).status);
    }
    expect(statuses.slice(0, 10).every((s) => s === 204)).toBe(true);
    expect(statuses[10]).toBe(429);
    expect(record).toHaveBeenCalledTimes(10);
  });
});
