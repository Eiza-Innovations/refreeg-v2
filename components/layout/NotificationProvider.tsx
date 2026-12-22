"use client";

import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { syncPush } from "@/lib/notifications/push-client";

export function NotificationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data, status } = useSession();
  const userId = data?.user?.id ?? null;
  useEffect(() => {
    if (status === "loading") return;
    const sync = () => {
      syncPush(userId).catch(() => {});
    };
    sync();
    window.addEventListener("focus", sync);
    return () => window.removeEventListener("focus", sync);
  }, [status, userId]);
  return <>{children}</>;
}
