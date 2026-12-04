import * as Sentry from "@sentry/nextjs";
import { isThirdPartyNoise } from "@/lib/errors/third-party-noise";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment:
    process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT || process.env.NODE_ENV,

  tracesSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 1,

  replaysSessionSampleRate: 0.01,
  replaysOnErrorSampleRate: 1,
  debug: false,

  beforeSend(event, hint) {
    const error = hint?.originalException as { message?: string } | undefined;
    const message = `${error?.message ?? ""} ${event.message ?? ""}`;
    const frames = event.exception?.values?.[0]?.stacktrace?.frames ?? [];
    const sources = frames.map((frame) => frame.filename ?? "").join("\n");
    if (isThirdPartyNoise(message, sources)) return null;
    return event;
  },
});

if (typeof window !== "undefined") {
  const loadReplay = () => {
    Sentry.lazyLoadIntegration("replayIntegration")
      .then((replayIntegration) => Sentry.addIntegration(replayIntegration()))
      .catch(() => {});
  };

  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(loadReplay, { timeout: 5000 });
  } else {
    setTimeout(loadReplay, 3000);
  }
}
