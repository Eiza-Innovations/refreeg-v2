import { getClientIp } from "@/lib/api/client-ip";

describe("getClientIp", () => {
  it("prefers the rightmost X-Forwarded-For entry over spoofable X-Real-IP", () => {
    const headers = new Headers({
      "x-real-ip": "46.101.201.155",
      "x-forwarded-for": "10.0.0.1, 203.0.113.99",
    });

    expect(getClientIp(headers)).toBe("203.0.113.99");
  });

  it("falls back to X-Real-IP when X-Forwarded-For is absent", () => {
    const headers = new Headers({
      "x-real-ip": "198.51.100.42",
    });

    expect(getClientIp(headers)).toBe("198.51.100.42");
  });

  it("returns null when neither header is present", () => {
    expect(getClientIp(new Headers())).toBeNull();
  });
});
