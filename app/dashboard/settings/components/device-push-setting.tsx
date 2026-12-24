"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  disablePush,
  enablePush,
  getSubscription,
  ownsSubscription,
  preparePushRegistration,
  pushSupport,
} from "@/lib/notifications/push-client";
import { P } from "@/components/marketing/Typography";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { SettingsSwitch } from "./settings-switch";

export function DevicePushSetting({ userId }: { userId?: string }) {
  const prepared =
    useRef<Awaited<ReturnType<typeof preparePushRegistration>>>(null);
  const busy = useRef(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [state, setState] = useState({
    support: "unsupported" as ReturnType<typeof pushSupport>,
    configured: false,
    blocked: false,
    enabled: false,
    ready: false,
    requestingPermission: false,
    setupError: "",
  });
  useEffect(() => {
    let active = true;
    let generation = 0;
    const refresh = async () => {
      if (busy.current) return;
      const current = ++generation;
      const support = pushSupport();
      let setupError = "";
      const [sub, config] =
        support === "supported"
          ? await Promise.all([
              getSubscription().catch(() => null),
              preparePushRegistration().catch((error: Error) => {
                setupError = error.message;
                return null;
              }),
            ])
          : [null, null];
      if (!active || busy.current || current !== generation) return;
      prepared.current = config;
      setState({
        support,
        configured: Boolean(config),
        blocked:
          support === "supported" && Notification.permission === "denied",
        enabled:
          Boolean(sub) &&
          ownsSubscription(userId) &&
          support === "supported" &&
          Notification.permission === "granted",
        ready: true,
        requestingPermission: false,
        setupError,
      });
    };
    void refresh();
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
    };
  }, [userId, refreshKey]);

  const toggle = useMutation({
    mutationFn: async (enabled: boolean) => {
      if (!userId) throw new Error("Sign in to enable notifications.");
      if (enabled) return enablePush(userId, prepared.current);
      await disablePush();
      return false;
    },
    onMutate: (enabled) => {
      const previous = state.enabled;
      setState((prev) => ({ ...prev, enabled }));
      return { previous };
    },
    onSuccess: (enabled) =>
      setState((prev) => ({
        ...prev,
        enabled,
        blocked: Notification.permission === "denied",
      })),
    onError: (_error, _enabled, context) =>
      setState((prev) => ({
        ...prev,
        enabled:
          ownsSubscription(userId) && (context?.previous ?? prev.enabled),
      })),
    onSettled: () => {
      busy.current = false;
    },
  });

  const change = (enabled: boolean) => {
    if (busy.current) return;
    busy.current = true;
    toggle.reset();
    if (!enabled || Notification.permission === "granted") {
      toggle.mutate(enabled);
      return;
    }
    // The OS permission prompt must be initiated directly by the user gesture.
    setState((prev) => ({
      ...prev,
      requestingPermission: true,
      setupError: "",
    }));
    void Notification.requestPermission()
      .then((permission) => {
        setState((prev) => ({
          ...prev,
          requestingPermission: false,
          blocked: permission === "denied",
        }));
        if (permission === "granted") toggle.mutate(true);
        else busy.current = false;
      })
      .catch(() => {
        busy.current = false;
        setState((prev) => ({
          ...prev,
          requestingPermission: false,
          setupError:
            "Could not request notification permission. Please try again.",
        }));
      });
  };

  const description = !state.ready
    ? "Checking browser support…"
    : state.support === "install"
      ? "On iPhone or iPad, add RefreeG to your Home Screen and open it as a web app."
      : state.support === "insecure"
        ? "Browser push requires a secure connection (HTTPS)."
        : state.support !== "supported"
          ? "This browser does not support push notifications."
          : state.blocked
            ? "Notifications are blocked. Allow RefreeG in your browser settings."
            : !state.configured
              ? "Browser push is currently unavailable."
              : "Receive notifications even when RefreeG is closed.";

  return (
    <div className="rounded-2xl bg-cream-muted/80 px-5 py-5 sm:px-6">
      <div className="flex items-center justify-between gap-6">
        <div>
          <P className="text-[15px] font-semibold text-ink">
            Push on this browser
          </P>
          <P className="mt-1 text-sm text-ink/55">{description}</P>
        </div>
        <SettingsSwitch
          checked={state.enabled}
          disabled={
            !state.ready ||
            state.support !== "supported" ||
            (state.blocked && !state.enabled) ||
            (!state.configured && !state.enabled) ||
            state.requestingPermission ||
            toggle.isPending ||
            !userId
          }
          aria-label="Push on this browser"
          aria-busy={toggle.isPending || state.requestingPermission}
          onCheckedChange={change}
        />
      </div>
      {(toggle.isPending || state.requestingPermission) && (
        <div role="status">
          <P className="mt-2 text-sm text-ink/55">
            {state.requestingPermission
              ? "Waiting for permission…"
              : "Saving notification setting…"}
          </P>
        </div>
      )}
      {(toggle.error || state.setupError) && (
        <FieldError
          message={toggle.error?.message ?? state.setupError}
          className="mt-2 text-sm"
        />
      )}
      {state.ready && state.support === "supported" && !state.configured && (
        <Button
          type="button"
          variant="link"
          className="mt-2 text-sm font-semibold text-blue-accent"
          onClick={() => {
            if (busy.current) return;
            setState((prev) => ({ ...prev, ready: false, setupError: "" }));
            setRefreshKey((value) => value + 1);
          }}
        >
          Try again
        </Button>
      )}
    </div>
  );
}
