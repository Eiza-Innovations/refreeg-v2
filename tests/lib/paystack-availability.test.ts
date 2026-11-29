import {
  isFlutterwaveConfigured,
  isPaystackAvailable,
  isPaystackCircuitOpen,
  isPaystackForceDisabled,
  recordPaystackFailure,
  recordPaystackSuccess,
  resetPaystackCircuit,
} from "@/lib/payments/paystack-availability";

describe("paystack availability (one source of truth for the fallback)", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    jest.useRealTimers();
    resetPaystackCircuit();
    delete process.env.PAYSTACK_DISABLED;
    process.env.FLUTTERWAVE_SECRET_KEY = "sk_test_fallback";
  });

  afterAll(() => {
    process.env = { ...originalEnv };
  });

  it("treats Paystack as available by default", () => {
    expect(isPaystackAvailable()).toBe(true);
    expect(isPaystackCircuitOpen()).toBe(false);
  });

  it("reads the PAYSTACK_DISABLED kill switch", () => {
    for (const value of ["1", "true", "yes"]) {
      process.env.PAYSTACK_DISABLED = value;
      expect(isPaystackForceDisabled()).toBe(true);
      expect(isPaystackAvailable()).toBe(false);
      // The kill switch is not a circuit state — the breaker stays closed.
      expect(isPaystackCircuitOpen()).toBe(false);
      process.env.PAYSTACK_DISABLED = "off";
      expect(isPaystackForceDisabled()).toBe(false);
    }
  });

  it("opens the breaker only after three consecutive provider-side failures", () => {
    recordPaystackFailure();
    recordPaystackFailure();
    expect(isPaystackAvailable()).toBe(true);

    recordPaystackFailure();
    expect(isPaystackCircuitOpen()).toBe(true);
    expect(isPaystackAvailable()).toBe(false);
  });

  it("closes immediately after a successful initialization", () => {
    recordPaystackFailure();
    recordPaystackFailure();
    recordPaystackFailure();
    expect(isPaystackAvailable()).toBe(false);

    recordPaystackSuccess();
    expect(isPaystackCircuitOpen()).toBe(false);
    expect(isPaystackAvailable()).toBe(true);
  });

  it("half-opens after the five-minute cooldown and re-opens on one failure", () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-11-29T09:00:00Z"));

    recordPaystackFailure();
    recordPaystackFailure();
    recordPaystackFailure();
    expect(isPaystackAvailable()).toBe(false);

    // Six minutes later the breaker lets one attempt through.
    jest.setSystemTime(new Date("2026-11-29T09:06:00Z"));
    expect(isPaystackCircuitOpen()).toBe(false);
    expect(isPaystackAvailable()).toBe(true);

    // A single failure inside the half-open window re-opens it at once.
    recordPaystackFailure();
    expect(isPaystackCircuitOpen()).toBe(true);
    expect(isPaystackAvailable()).toBe(false);
  });

  it("reports whether the Flutterwave fallback is configured", () => {
    expect(isFlutterwaveConfigured()).toBe(true);
    delete process.env.FLUTTERWAVE_SECRET_KEY;
    expect(isFlutterwaveConfigured()).toBe(false);
  });
});
