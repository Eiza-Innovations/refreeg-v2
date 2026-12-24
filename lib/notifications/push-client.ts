const API = "/api/push/subscriptions";
const OWNER_KEY = "refreeg.push.owner";
const OWNER_CACHE = "refreeg-push-account-v1";
const OWNER_PATH = "/__refreeg_push_owner__";

// Service workers cannot read localStorage. This cache entry is local only,
// never fetched over the network, and is removed before subscription cleanup.
async function markWorkerOwner(userId: string | null) {
  if (typeof caches === "undefined") return;
  const cache = await caches.open(OWNER_CACHE);
  if (userId) await cache.put(OWNER_PATH, new Response(userId));
  else await cache.delete(OWNER_PATH);
  if (!userId && "serviceWorker" in navigator) {
    const registration = await navigator.serviceWorker.getRegistration("/");
    const notifications = await registration?.getNotifications?.();
    notifications?.forEach((notification) => notification.close());
  }
}
const SYNC_INTERVAL_MS = 5 * 60_000;

let inFlight: Promise<unknown> | null = null;
let lastSync: { userId: string; endpoint: string; at: number } | null = null;

export function pushSupport() {
  if (typeof window === "undefined") return "unsupported";
  if (!window.isSecureContext) return "insecure";
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone =
    (navigator as Navigator & { standalone?: boolean }).standalone ||
    window.matchMedia?.("(display-mode: standalone)")?.matches;
  if (ios && !standalone) return "install";
  return "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
    ? "supported"
    : "unsupported";
}

export function isPushSupported() {
  return pushSupport() === "supported";
}

/** Read the current server configuration, not a key embedded at build time. */
export async function fetchPushPublicKey(): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  let response: Response;
  try {
    response = await fetch("/api/push/public-key", {
      cache: "no-store",
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
  if (response.status === 503) return null;
  if (!response.ok)
    throw new Error("Could not load browser push configuration.");
  const data = await response.json();
  if (typeof data?.publicKey !== "string" || !data.publicKey) {
    throw new Error("Invalid browser push configuration.");
  }
  return data.publicKey;
}

export async function getSubscription() {
  if (!isPushSupported()) return null;
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager.getSubscription()) ?? null;
}

export function ownsSubscription(userId: string | null | undefined) {
  try {
    return Boolean(userId && localStorage.getItem(OWNER_KEY) === userId);
  } catch {
    return false;
  }
}

/** Prepare the worker before the user clicks, preserving user activation. */
export async function preparePushRegistration() {
  if (!isPushSupported()) return null;
  const [publicKey, registration] = await Promise.all([
    fetchPushPublicKey(),
    navigator.serviceWorker.register("/sw.js", { scope: "/" }),
  ]);
  if (!publicKey) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const ready = registration.active
      ? registration
      : await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<never>((_, reject) => {
            timer = setTimeout(
              () =>
                reject(
                  new Error("Browser notification setup timed out. Try again."),
                ),
              10_000,
            );
          }),
        ]);
    return { publicKey, registration: ready };
  } finally {
    clearTimeout(timer);
  }
}

async function subscriptionRequest(method: "POST" | "DELETE", body: unknown) {
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    method === "POST" ? 30_000 : 5_000,
  );
  try {
    return await fetch(API, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function saveSubscription(
  subscription: PushSubscription,
  userId: string,
) {
  // This write is idempotent. Retry once on a transport or transient server error.
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await subscriptionRequest("POST", {
      ...subscription.toJSON(),
      expectedUserId: userId,
    }).catch(() => null);
    if (response?.ok) {
      await markWorkerOwner(userId);
      localStorage.setItem(OWNER_KEY, userId);
      lastSync = { userId, endpoint: subscription.endpoint, at: Date.now() };
      return;
    }
    if (response?.status === 429)
      throw new Error(
        "Browser registration limit reached. Remove an existing browser or try again later.",
      );
    if (response && response.status < 500) {
      throw new Error(
        "Could not register browser notifications. Sign in again and retry.",
      );
    }
    if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(
    "Could not register browser notifications. Please try again.",
  );
}

async function removeSubscription(subscription: PushSubscription) {
  await markWorkerOwner(null).catch(() => {});
  // Reject automatic re-registration after an explicit disable/account change,
  // even if the remote cleanup fails.
  localStorage.removeItem(OWNER_KEY);
  lastSync = null;
  // Either local unsubscribe or server deletion makes this subscription ineffective.
  let localRemoved = false;
  try {
    await subscription.unsubscribe();
    localRemoved =
      (await getSubscription())?.endpoint !== subscription.endpoint;
  } catch {
    // Still attempt server removal if the browser refuses.
  }
  const serverRemoved = await subscriptionRequest("DELETE", {
    endpoint: subscription.endpoint,
  })
    .then((response) => response.ok)
    .catch(() => false);
  if (!localRemoved && !serverRemoved) {
    throw new Error(
      "Could not disable browser notifications. Please try again.",
    );
  }
  localStorage.removeItem(OWNER_KEY);
  lastSync = null;
}

/** Do not allow a focus/login reconciliation to race a toggle in this tab. */
function exclusive<T>(operation: () => Promise<T>): Promise<T> {
  const previous = inFlight;
  const task = previous
    ? previous.catch(() => {}).then(operation)
    : operation();
  inFlight = task;
  void task
    .finally(() => {
      if (inFlight === task) inFlight = null;
    })
    .catch(() => {});
  return task;
}

function applicationServerKey(publicKey: string) {
  return Uint8Array.from(
    atob(
      publicKey
        .replace(/-/g, "+")
        .replace(/_/g, "/")
        .padEnd(Math.ceil(publicKey.length / 4) * 4, "="),
    ),
    (char) => char.charCodeAt(0),
  );
}

async function subscribeError(error: unknown) {
  if (error instanceof DOMException && error.name === "NotAllowedError") {
    return new Error(
      "Allow notifications in your browser settings and try again.",
    );
  }
  const brave = (
    navigator as Navigator & {
      brave?: { isBrave(): Promise<boolean> };
    }
  ).brave;
  if (await brave?.isBrave().catch(() => false)) {
    return new Error(
      'Browser push is unavailable. In Brave, enable "Use Google services for push messaging" in Privacy and security, then restart the browser.',
    );
  }
  return new Error(
    "The browser could not register for push notifications. Check your browser permissions and connection, then try again.",
  );
}

export function enablePush(
  userId: string,
  prepared?: Awaited<ReturnType<typeof preparePushRegistration>>,
) {
  return exclusive(async () => {
    if (!isPushSupported() || Notification.permission !== "granted")
      return false;
    const config = prepared ?? (await preparePushRegistration());
    if (!config) throw new Error("Browser push is not configured.");
    const key = applicationServerKey(config.publicKey);
    const old = await config.registration.pushManager.getSubscription();
    let subscription = old;
    if (old) {
      const oldKey = old.options.applicationServerKey;
      const matches =
        oldKey &&
        new Uint8Array(oldKey).every((value, index) => value === key[index]) &&
        oldKey.byteLength === key.byteLength;
      if (!ownsSubscription(userId) || !matches) {
        await removeSubscription(old);
        if (await config.registration.pushManager.getSubscription())
          throw new Error(
            "Could not remove this browser's previous subscription. Please try again.",
          );
        subscription = null;
      }
    }
    const created = !subscription;
    if (!subscription) {
      try {
        subscription = await config.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: key,
        });
      } catch (error) {
        throw await subscribeError(error);
      }
    }
    try {
      await saveSubscription(subscription, userId);
      return true;
    } catch (error) {
      // A browser-only subscription must not appear enabled, or get rebound later.
      if (created) {
        await removeSubscription(subscription).catch(() => {});
        localStorage.removeItem(OWNER_KEY);
        lastSync = null;
      }
      throw error;
    }
  });
}

export function disablePush() {
  return exclusive(async () => {
    await markWorkerOwner(null).catch(() => {});
    const subscription = await getSubscription();
    if (subscription) await removeSubscription(subscription);
    else if (typeof window !== "undefined") {
      localStorage.removeItem(OWNER_KEY);
      lastSync = null;
    }
  });
}

export function syncPush(userId: string | null) {
  // A signed-out/account-switch reconciliation must run even after an in-flight toggle.
  if (inFlight && userId && ownsSubscription(userId)) return Promise.resolve();
  return exclusive(async () => {
    const subscription = await getSubscription();
    if (!subscription) {
      await markWorkerOwner(null).catch(() => {});
      return;
    }
    if (
      !userId ||
      !ownsSubscription(userId) ||
      Notification.permission !== "granted"
    ) {
      await removeSubscription(subscription);
      return;
    }
    if (
      lastSync?.userId === userId &&
      lastSync.endpoint === subscription.endpoint &&
      Date.now() - lastSync.at < SYNC_INTERVAL_MS
    )
      return;
    await saveSubscription(subscription, userId);
  });
}
