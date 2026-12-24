async function matchesPushOwner(recipient) {
  if (typeof recipient !== "string" || !recipient) return false;
  try {
    const cache = await caches.open("refreeg-push-account-v1");
    const owner = await cache.match("/__refreeg_push_owner__");
    return Boolean(owner && (await owner.text()) === recipient);
  } catch {
    return false;
  }
}

self.addEventListener("push", (event) => {
  if (!event.data) return;
  event.waitUntil(
    (async () => {
      let data;
      try {
        data = event.data.json();
      } catch {
        return;
      }
      if (!(await matchesPushOwner(data.recipient))) return;
      if (typeof data.title !== "string" || typeof data.body !== "string")
        return;
      await self.registration.showNotification(data.title, {
        body: data.body,
        icon: "/icons/push-192.png",
        tag: typeof data.tag === "string" ? data.tag : undefined,
        data: { url: data.url, recipient: data.recipient },
      });
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      if (!(await matchesPushOwner(event.notification.data?.recipient))) return;
      let target = new URL("/dashboard", self.location.origin);
      try {
        const url = new URL(
          event.notification.data?.url || "/dashboard",
          self.location.origin,
        );
        if (
          url.origin === self.location.origin &&
          !url.username &&
          !url.password
        )
          target = url;
      } catch {
        /* Invalid link: open dashboard. */
      }
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const existing = windows.find((client) => client.url === target.href);
      if (existing) return existing.focus();
      return self.clients.openWindow(target.href);
    })(),
  );
});
