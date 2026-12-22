/** @jest-environment node */
import { fetchPushPublicKey } from "@/lib/notifications/push-client";

const originalFetch = global.fetch;

describe("browser push runtime configuration", () => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("requests the runtime key without caching", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ publicKey: "first" })),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ publicKey: "second" })),
      );
    expect(await fetchPushPublicKey()).toBe("first");
    expect(await fetchPushPublicKey()).toBe("second");
    expect(global.fetch).toHaveBeenCalledWith("/api/push/public-key", {
      cache: "no-store",
      signal: expect.any(AbortSignal),
    });
  });

  it("returns null if server push is unavailable", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(new Response(null, { status: 503 }));
    expect(await fetchPushPublicKey()).toBeNull();
  });

  it("rejects unsuccessful or invalid responses", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({})));
    await expect(fetchPushPublicKey()).rejects.toThrow("Could not load");
    await expect(fetchPushPublicKey()).rejects.toThrow("Invalid browser push");
  });
});
