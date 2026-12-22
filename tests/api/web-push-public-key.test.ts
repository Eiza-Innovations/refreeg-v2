/** @jest-environment node */
import { GET } from "@/app/api/push/public-key/route";

const originals = { ...process.env };
const publicKey = (byte: number) =>
  Buffer.concat([Buffer.from([4]), Buffer.alloc(64, byte)]).toString(
    "base64url",
  );

describe("runtime web push public key", () => {
  beforeEach(() => {
    process.env.VAPID_PUBLIC_KEY = publicKey(1);
    process.env.VAPID_PRIVATE_KEY = "private-key";
    process.env.VAPID_SUBJECT = "mailto:test@example.com";
  });
  afterEach(() => {
    process.env = { ...originals };
  });

  it("returns only the public key with caching disabled", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ publicKey: publicKey(1) });
  });

  it("reads the current runtime value on each request", async () => {
    expect(await (await GET()).json()).toEqual({ publicKey: publicKey(1) });
    process.env.VAPID_PUBLIC_KEY = publicKey(2);
    expect(await (await GET()).json()).toEqual({ publicKey: publicKey(2) });
  });

  it.each(["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT"])(
    "returns 503 when %s is not configured",
    async (name) => {
      delete process.env[name];
      const response = await GET();
      expect(response.status).toBe(503);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(await response.json()).toEqual({
        error: "Browser push is not configured.",
      });
    },
  );

  it("does not return a malformed public key", async () => {
    process.env.VAPID_PUBLIC_KEY = "malformed";
    expect((await GET()).status).toBe(503);
  });
});
