/**
 * @jest-environment jsdom
 */
import * as Sentry from "@sentry/nextjs";
import { reportClientError } from "@/lib/api/client-error-reporter";
import { isThirdPartyNoise } from "@/lib/errors/third-party-noise";

jest.mock("@sentry/nextjs", () => ({ captureException: jest.fn() }));

describe("isThirdPartyNoise", () => {
  it.each([
    "undefined is not an object (evaluating 'window.ethereum.selectedAddress = undefined')",
    "Failed to connect to MetaMask",
    "Can't find variable: SCDynimacBridge",
    "Can't find variable: __firefox__",
    "Extension context invalidated.",
  ])("drops %s", (message) => {
    expect(isThirdPartyNoise(message)).toBe(true);
  });

  it.each([
    "at e (https://www.refreeg.com/executors/200.js:1:9)",
    "at inject (chrome-extension://abc/inpage.js:2:1)",
    "at x (safari-web-extension://abc/content.js:2:1)",
  ])("drops errors thrown from %s", (stack) => {
    expect(isThirdPartyNoise("Cannot read properties", stack)).toBe(true);
  });

  it.each([
    ["Load failed", ""],
    ["Cannot read properties of undefined (reading 'M_ID')", ""],
    ["Failed to connect to the payment provider", ""],
    ["boom", "at a (https://www.refreeg.com/_next/static/chunks/200.js:1:1)"],
    ["boom", "at a (webpack://app/components/extensions/List.tsx:1:1)"],
  ])("keeps app error %s %s", (message, stack) => {
    expect(isThirdPartyNoise(message, stack)).toBe(false);
  });
});

describe("reportClientError", () => {
  const send = jest.fn().mockResolvedValue({});

  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = send;
  });

  it("does not report third-party noise", () => {
    reportClientError(new Error("Failed to connect to MetaMask"), {
      type: "unhandled-rejection",
    });

    expect(send).not.toHaveBeenCalled();
    expect(Sentry.captureException).not.toHaveBeenCalled();
  });

  it("reports an app error", () => {
    reportClientError(new Error("Checkout broke"), { type: "window" });

    expect(send).toHaveBeenCalledTimes(1);
    expect(Sentry.captureException).toHaveBeenCalledTimes(1);
  });
});
