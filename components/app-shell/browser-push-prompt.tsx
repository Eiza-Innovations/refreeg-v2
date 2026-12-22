"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  fetchPushPublicKey,
  getSubscription,
  ownsSubscription,
  isPushSupported,
} from "@/lib/notifications/push-client";

export function BrowserPushPrompt({ onNavigate }: { onNavigate: () => void }) {
  const { data } = useSession();
  const userId = data?.user?.id;
  const key = `refreeg.push.dismissed.${userId}`;
  const [show, setShow] = useState(false);
  useEffect(() => {
    setShow(false);
    if (
      !userId ||
      !isPushSupported() ||
      Notification.permission === "denied" ||
      localStorage.getItem(key)
    )
      return;
    let active = true;
    Promise.all([getSubscription(), fetchPushPublicKey()])
      .then(([subscription, publicKey]) => {
        if (active)
          setShow(
            (!subscription || !ownsSubscription(userId)) && Boolean(publicKey),
          );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [userId, key]);
  if (!show) return null;
  return (
    <div className="mx-5 my-3 rounded-xl bg-bone p-3">
      <p className="text-sm font-semibold text-ink">
        Get browser notifications
      </p>
      <p className="mt-1 text-xs text-ink/60">
        Receive updates even when RefreeG is closed.
      </p>
      <div className="mt-2 flex gap-4 text-sm">
        <Link
          href="/dashboard/settings/notifications"
          onClick={onNavigate}
          className="font-semibold text-blue-accent"
        >
          Enable notifications
        </Link>
        <button
          type="button"
          className="text-ink/60"
          onClick={() => {
            localStorage.setItem(key, "1");
            setShow(false);
          }}
        >
          Not now
        </button>
      </div>
    </div>
  );
}
