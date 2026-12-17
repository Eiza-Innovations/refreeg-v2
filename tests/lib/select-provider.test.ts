import { selectPaymentProvider } from "@/lib/payments/select-provider";

describe("selectPaymentProvider", () => {
  it("returns null providers when neither provider is available", () => {
    expect(
      selectPaymentProvider({
        paystackAvailable: false,
        flutterwaveConfigured: false,
      }),
    ).toEqual({
      primaryProvider: null,
      fallbackProvider: null,
      reason: "no_provider_available",
    });
  });

  it("routes to flutterwave when paystack is unavailable", () => {
    expect(
      selectPaymentProvider({
        paystackAvailable: false,
        flutterwaveConfigured: true,
      }),
    ).toEqual({
      primaryProvider: "flutterwave",
      fallbackProvider: null,
      reason: "paystack_unavailable",
    });
  });

  it("routes to paystack when flutterwave is unconfigured", () => {
    expect(
      selectPaymentProvider({
        paystackAvailable: true,
        flutterwaveConfigured: false,
      }),
    ).toEqual({
      primaryProvider: "paystack",
      fallbackProvider: null,
      reason: "flutterwave_unavailable",
    });
  });

  it("locks recurring pledges and saved cards to paystack without fallback", () => {
    expect(selectPaymentProvider({ isRecurringPledge: true })).toEqual({
      primaryProvider: "paystack",
      fallbackProvider: null,
      reason: "channel_locked",
    });

    expect(selectPaymentProvider({ channel: "saved_card" })).toEqual({
      primaryProvider: "paystack",
      fallbackProvider: null,
      reason: "channel_locked",
    });
  });

  it("locks apple_pay and opay to paystack with flutterwave fallback", () => {
    expect(selectPaymentProvider({ channel: "apple_pay" })).toEqual({
      primaryProvider: "paystack",
      fallbackProvider: "flutterwave",
      reason: "channel_locked",
    });

    expect(selectPaymentProvider({ channel: "OPay" })).toEqual({
      primaryProvider: "paystack",
      fallbackProvider: "flutterwave",
      reason: "channel_locked",
    });
  });

  it("prefers the split-ready provider when only one provider can split", () => {
    expect(
      selectPaymentProvider({
        isInternational: true,
        ownerSubaccounts: {
          hasPaystackSubaccount: true,
          hasFlutterwaveSubaccount: false,
          canProvisionFlutterwave: false,
        },
      }),
    ).toEqual({
      primaryProvider: "paystack",
      fallbackProvider: null,
      reason: "split_readiness",
    });

    expect(
      selectPaymentProvider({
        isInternational: false,
        ownerSubaccounts: {
          hasPaystackSubaccount: false,
          hasFlutterwaveSubaccount: false,
          canProvisionFlutterwave: true,
        },
      }),
    ).toEqual({
      primaryProvider: "flutterwave",
      fallbackProvider: null,
      reason: "split_readiness",
    });
  });

  it("routes international and non-NGN donations to flutterwave with paystack fallback", () => {
    expect(selectPaymentProvider({ isInternational: true })).toEqual({
      primaryProvider: "flutterwave",
      fallbackProvider: "paystack",
      reason: "international_pricing",
    });

    expect(selectPaymentProvider({ currency: "USD" })).toEqual({
      primaryProvider: "flutterwave",
      fallbackProvider: "paystack",
      reason: "international_pricing",
    });
  });

  it("defaults local NGN donations to paystack with flutterwave fallback", () => {
    expect(selectPaymentProvider({ currency: "NGN" })).toEqual({
      primaryProvider: "paystack",
      fallbackProvider: "flutterwave",
      reason: "local_pricing",
    });
  });
});

describe("selectPaymentProvider for creators outside Nigeria", () => {
  it("uses Flutterwave only, even on a Paystack-locked channel", () => {
    const result = selectPaymentProvider({
      ownerPayoutAbroad: true,
      channel: "bank_transfer",
    });

    expect(result.primaryProvider).toBe("flutterwave");
    expect(result.fallbackProvider).toBeNull();
  });

  it.each([
    ["recurring pledges", { isRecurringPledge: true }],
    ["Flutterwave being unconfigured", { flutterwaveConfigured: false }],
  ])("offers no provider for %s", (_name, override) => {
    const result = selectPaymentProvider({
      ownerPayoutAbroad: true,
      paystackAvailable: true,
      ...override,
    });

    expect(result.primaryProvider).toBeNull();
    expect(result.fallbackProvider).toBeNull();
  });
});
