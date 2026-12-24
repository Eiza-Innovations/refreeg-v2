import {
  disablePush,
  enablePush,
  ownsSubscription,
  pushSupport,
  syncPush,
} from "@/lib/notifications/push-client";

const originalFetch = global.fetch;
const key = new Uint8Array(65);
key[0] = 4;
const configKey = btoa(String.fromCharCode(...key)).replace(/=+$/, "");
let subscription: PushSubscription | null;
const subscribe = jest.fn();
const getSubscription = jest.fn(async () => subscription);
const registration = {
  pushManager: { getSubscription, subscribe },
} as unknown as ServiceWorkerRegistration;

function makeSubscription() {
  return {
    endpoint: "https://fcm.googleapis.com/fcm/send/example",
    options: { applicationServerKey: key.buffer },
    toJSON: () => ({
      endpoint: "https://fcm.googleapis.com/fcm/send/example",
      keys: {},
    }),
    unsubscribe: jest.fn(async () => {
      subscription = null;
      return true;
    }),
  } as unknown as PushSubscription;
}

function response(status: number) {
  return { status, ok: status >= 200 && status < 300 } as Response;
}

describe("push registration lifecycle", () => {
  beforeEach(() => {
    localStorage.clear();
    subscription = null;
    Object.defineProperty(window, "isSecureContext", {
      configurable: true,
      value: true,
    });
    Object.defineProperty(window, "PushManager", {
      configurable: true,
      value: function () {},
    });
    Object.defineProperty(window, "Notification", {
      configurable: true,
      value: { permission: "granted" },
    });
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { getRegistration: jest.fn(async () => registration) },
    });
    subscribe.mockImplementation(async () => {
      subscription = makeSubscription();
      return subscription;
    });
    global.fetch = jest.fn().mockResolvedValue(response(200));
  });
  afterEach(async () => {
    await disablePush().catch(() => {});
    global.fetch = originalFetch;
  });

  it("requires a secure context", () => {
    Object.defineProperty(window, "isSecureContext", {
      configurable: true,
      value: false,
    });
    expect(pushSupport()).toBe("insecure");
  });

  it("retries a transient server failure and confirms ownership only after registration", async () => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(response(503))
      .mockResolvedValueOnce(response(200));
    await expect(
      enablePush("user-1", { publicKey: configKey, registration }),
    ).resolves.toBe(true);
    expect(subscribe).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(ownsSubscription("user-1")).toBe(true);
    await syncPush("user-1");
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it("cleans up a new browser subscription when registration fails", async () => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(response(409))
      .mockResolvedValueOnce(response(200));
    await expect(
      enablePush("user-1", { publicKey: configKey, registration }),
    ).rejects.toThrow("Could not register");
    expect(subscription).toBeNull();
    expect(ownsSubscription("user-1")).toBe(false);
  });

  it("disables locally even if server removal fails", async () => {
    subscription = makeSubscription();
    localStorage.setItem("refreeg.push.owner", "user-1");
    (global.fetch as jest.Mock).mockRejectedValueOnce(new Error("offline"));
    await expect(disablePush()).resolves.toBeUndefined();
    expect(subscription).toBeNull();
    expect(ownsSubscription("user-1")).toBe(false);
  });
  it("does not claim successful disable when local unsubscribe and server ownership both fail", async () => {
    subscription = makeSubscription();
    (subscription.unsubscribe as jest.Mock).mockResolvedValue(false);
    localStorage.setItem("refreeg.push.owner", "user-1");
    (global.fetch as jest.Mock).mockResolvedValueOnce(response(409));
    await expect(disablePush()).rejects.toThrow("Could not disable");
    expect(ownsSubscription("user-1")).toBe(false);
  });
});
