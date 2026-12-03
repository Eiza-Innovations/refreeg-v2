/**
 * @jest-environment node
 */
import {
  calculatePaymentBreakdown,
  isLocalOnlyPaystackChannel,
  PAYSTACK_INTERNATIONAL_CHANNELS,
  PAYSTACK_LOCAL_CHANNELS,
  resolveProviderChargeSplit,
} from "@/lib/payments/fee-breakdown";
import { GET as getGeoRegion } from "@/app/api/geo/region/route";

describe("calculatePaymentBreakdown (unified single source of truth)", () => {
  const originalFee = process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = "2";
  });

  afterAll(() => {
    if (originalFee === undefined) {
      delete process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;
    } else {
      process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = originalFee;
    }
  });

  it("prices local Paystack donations at 1.5% + ₦100 (capped at ₦2,000) and excludes apple_pay", () => {
    const tenK = calculatePaymentBreakdown({
      amount: 10_000,
      provider: "paystack",
      isInternational: false,
    });
    expect(tenK).toMatchObject({
      donationAmount: 10_000,
      serviceFee: 200,
      providerFee: 257,
      totalCharge: 10_457,
      platformNetShare: 200,
      providerSplitCharge: 457,
      isInternational: false,
    });
    expect(tenK.paystackChannels).toEqual(PAYSTACK_LOCAL_CHANNELS);
    expect(tenK.paystackChannels).not.toContain("apple_pay");

    const oneMillion = calculatePaymentBreakdown({
      amount: 1_000_000,
      provider: "paystack",
      isInternational: false,
    });
    expect(oneMillion.serviceFee).toBe(10_000);
    expect(oneMillion.providerFee).toBe(2_000);
  });

  it("prices international Paystack & Apple Pay donations at 3.9% + ₦100 (uncapped) so campaigns receive 100%", () => {
    const tenKIntl = calculatePaymentBreakdown({
      amount: 10_000,
      provider: "paystack",
      isInternational: true,
    });
    expect(tenKIntl).toMatchObject({
      donationAmount: 10_000,
      serviceFee: 200,
      providerFee: 519,
      totalCharge: 10_719,
      platformNetShare: 200,
      providerSplitCharge: 719,
      isInternational: true,
    });
    expect(tenKIntl.paystackChannels).toEqual(PAYSTACK_INTERNATIONAL_CHANNELS);

    const paystackActual10k = tenKIntl.totalCharge * 0.039 + 100;
    expect(
      tenKIntl.providerSplitCharge - paystackActual10k,
    ).toBeGreaterThanOrEqual(200);

    const hundredKIntl = calculatePaymentBreakdown({
      amount: 100_000,
      provider: "paystack",
      isInternational: true,
    });
    expect(hundredKIntl).toMatchObject({
      donationAmount: 100_000,
      serviceFee: 2_000,
      providerFee: 4_244,
      totalCharge: 106_244,
      platformNetShare: 2_000,
      providerSplitCharge: 6_244,
    });

    const largeIntl = calculatePaymentBreakdown({
      amount: 1_000_000,
      provider: "paystack",
      isInternational: true,
    });
    expect(largeIntl.serviceFee).toBe(10_000);
    expect(largeIntl.providerFee).toBe(41_093);
  });

  it.each(["paystack", "flutterwave"] as const)(
    "keeps the %s wishlist checkout total aligned with verification",
    (provider) => {
      const amount = 10_000;
      const commission = 476.19;
      const quote = calculatePaymentBreakdown({ amount, provider });
      const split = resolveProviderChargeSplit(
        {
          amount,
          commission,
          serviceFee: quote.serviceFee,
          providerFee: quote.providerFee,
        },
        provider,
      );

      expect(split.totalCharge).toBe(quote.totalCharge);
      expect(split.totalCharge - split.providerSplitCharge).toBeCloseTo(
        amount - commission,
        2,
      );
    },
  );

  it("prices Flutterwave local (2% + 7.5% VAT = 2.15%) and international (3.8% + 7.5% VAT = 4.085%) with flat split covering providerFee", () => {
    const localFlw = calculatePaymentBreakdown({
      amount: 10_000,
      provider: "flutterwave",
      tipAmount: 500,
      isInternational: false,
    });
    expect(localFlw.serviceFee).toBe(200);
    expect(localFlw.providerFee).toBe(236);
    expect(localFlw.platformNetShare).toBe(700);
    expect(localFlw.providerSplitCharge).toBe(936);
    expect(localFlw.totalCharge).toBe(10_936);
    expect(localFlw.totalCharge - localFlw.providerSplitCharge).toBe(10_000);
    expect(
      localFlw.providerSplitCharge - localFlw.totalCharge * 0.0215,
    ).toBeGreaterThanOrEqual(700);

    const receiptFlw = calculatePaymentBreakdown({
      amount: 10_000,
      provider: "flutterwave",
      tipAmount: 10,
      isInternational: false,
    });
    expect(receiptFlw.providerFee).toBe(225);
    expect(receiptFlw.providerSplitCharge).toBe(435);
    expect(receiptFlw.totalCharge).toBe(10_435);
    expect(receiptFlw.totalCharge - receiptFlw.providerSplitCharge).toBe(
      10_000,
    );
    expect(
      receiptFlw.providerSplitCharge - receiptFlw.totalCharge * 0.0215,
    ).toBeGreaterThanOrEqual(210);

    const intlFlw = calculatePaymentBreakdown({
      amount: 10_000,
      provider: "flutterwave",
      isInternational: true,
    });
    expect(intlFlw.providerFee).toBe(435);
    expect(intlFlw.providerSplitCharge).toBe(635);
    expect(intlFlw.totalCharge).toBe(10_635);
    expect(intlFlw.totalCharge - intlFlw.providerSplitCharge).toBe(10_000);
    expect(
      intlFlw.providerSplitCharge - intlFlw.totalCharge * 0.04085,
    ).toBeGreaterThanOrEqual(200);
  });
});

describe("GET /api/geo/region (AWS CloudFront header detection)", () => {
  it("trusts only cloudfront-viewer-country and ignores spoofable client headers", async () => {
    const intlRes = await getGeoRegion({
      headers: new Headers({ "cloudfront-viewer-country": "gb" }),
    } as unknown as Request);
    expect(await intlRes.json()).toEqual({
      country: "GB",
      isInternational: true,
    });

    const ngRes = await getGeoRegion({
      headers: new Headers({ "cloudfront-viewer-country": "NG" }),
    } as unknown as Request);
    expect(await ngRes.json()).toEqual({
      country: "NG",
      isInternational: false,
    });

    const spoofedRes = await getGeoRegion({
      headers: new Headers({
        "cf-ipcountry": "US",
        "x-country-code": "GB",
      }),
    } as unknown as Request);
    expect(await spoofedRes.json()).toEqual({
      country: null,
      isInternational: null,
    });
  });

  it("resolveProviderChargeSplit strips apple_pay on local quotes and validates fee/amount inputs", () => {
    const split = resolveProviderChargeSplit(
      {
        amount: 10_000,
        isInternational: false,
        channels: ["apple_pay", "APPLE_PAY"],
      },
      "paystack",
    );
    expect(split.channels).toEqual(PAYSTACK_LOCAL_CHANNELS);
    expect(isLocalOnlyPaystackChannel("bank_transfer")).toBe(true);
    expect(isLocalOnlyPaystackChannel("USSD")).toBe(true);
    expect(isLocalOnlyPaystackChannel("opay")).toBe(true);
    expect(isLocalOnlyPaystackChannel("card")).toBe(false);

    expect(() =>
      resolveProviderChargeSplit({ amount: -100 }, "paystack"),
    ).toThrow("Invalid payment amount");
    expect(() =>
      resolveProviderChargeSplit({ amount: 1000, serviceFee: -1 }, "paystack"),
    ).toThrow("Invalid serviceFee");
  });
});
