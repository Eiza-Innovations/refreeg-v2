/** @jest-environment node */
import {
  quietHoursEnd,
  pushRetentionMs,
  reachedThresholds,
  retryAt,
} from "@/lib/notifications/web-push-policy";
import {
  isPushEndpoint,
  isPushKey,
} from "@/lib/notifications/web-push-endpoint";
import { toSafeNotificationPath } from "@/lib/notifications/safe-path";

describe("web push policy", () => {
  it("uses Lagos midnight and quiet hours boundaries", () => {
    expect(quietHoursEnd(new Date("2026-12-22T20:59:00Z"))).toBeNull();
    expect(quietHoursEnd(new Date("2026-12-22T21:00:00Z"))?.toISOString()).toBe(
      "2026-12-23T06:00:00.000Z",
    );
    expect(quietHoursEnd(new Date("2026-12-23T05:59:00Z"))?.toISOString()).toBe(
      "2026-12-23T06:00:00.000Z",
    );
    expect(quietHoursEnd(new Date("2026-12-23T06:00:00Z"))).toBeNull();
  });
  it("detects all reached thresholds, including exact boundaries", () => {
    expect(reachedThresholds(75, 100)).toEqual([25, 50, 75]);
    expect(reachedThresholds(120, 100)).toEqual([25, 50, 75, 100]);
    expect(reachedThresholds(0, 0)).toEqual([]);
  });
  it("uses configurable retention and rejects unsafe values", () => {
    const day = 24 * 60 * 60 * 1000;
    expect(pushRetentionMs("60")).toBe(60 * day);
    for (const invalid of ["", "0", "-1", "abc", "366", "1.5"]) {
      expect(pushRetentionMs(invalid)).toBe(30 * day);
    }
  });
  it("backs off retries", () => {
    expect(retryAt(new Date(0), 2).getTime()).toBe(120000);
  });
  it("validates push endpoints and subscription keys", () => {
    expect(isPushEndpoint("https://fcm.googleapis.com/fcm/send/test")).toBe(
      true,
    );
    expect(isPushEndpoint("https://web.push.apple.com/test")).toBe(true);
    expect(
      isPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/test"),
    ).toBe(true);
    expect(isPushEndpoint("https://fcm.googleapis.com.attacker.invalid")).toBe(
      false,
    );
    expect(isPushEndpoint("https://127.0.0.1")).toBe(false);
    expect(isPushEndpoint("https://fcm.googleapis.com:444/test")).toBe(false);
    expect(isPushKey(Buffer.alloc(16).toString("base64url"), 16)).toBe(true);
    expect(isPushKey("not-a-key", 16)).toBe(false);
  });
  it("rejects external and protocol-relative redirects", () => {
    expect(toSafeNotificationPath("/campaigns/123")).toBe("/campaigns/123");
    expect(toSafeNotificationPath("https://www.refreeg.com/dashboard")).toBe(
      "/dashboard",
    );
    expect(toSafeNotificationPath("//evil.test")).toBeNull();
    expect(
      toSafeNotificationPath("https://www.refreeg.com//evil.test"),
    ).toBeNull();
  });
});
