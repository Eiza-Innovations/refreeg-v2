/**
 * @jest-environment jsdom
 */
import * as Sentry from "@sentry/nextjs";

jest.mock("@sentry/nextjs", () => ({
  init: jest.fn(),
  lazyLoadIntegration: jest.fn(() => new Promise(() => {})),
}));

describe("client Sentry beforeSend", () => {
  let beforeSend: (event: object, hint: object) => object | null;

  beforeAll(async () => {
    await import("@/instrumentation-client");
    beforeSend = (Sentry.init as jest.Mock).mock.calls[0][0].beforeSend;
  });

  const fromFile = (filename: string) => ({
    exception: { values: [{ stacktrace: { frames: [{ filename }] } }] },
  });

  it("drops a wallet error by message", () => {
    const originalException = new Error("Failed to connect to MetaMask");

    expect(beforeSend({}, { originalException })).toBeNull();
  });

  it("drops an error by script file", () => {
    expect(beforeSend(fromFile("app:///executors/200.js"), {})).toBeNull();
  });

  it("keeps an app error", () => {
    const event = fromFile("app:///_next/static/chunks/main.js");
    const originalException = new Error("Checkout broke");

    expect(beforeSend(event, { originalException })).toBe(event);
  });
});
