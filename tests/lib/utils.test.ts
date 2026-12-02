import { cn, getInitials, formatCurrency, getBaseURL } from "@/lib/utils";
import {
  calculateServiceFee,
  calculateProviderFee,
} from "@/lib/payments/fee-breakdown";
import { calculateLegacyProviderFee } from "@/lib/payments/legacy-fees";

describe("lib/utils", () => {
  it("derives initials and handles blank names", () => {
    expect(getInitials("  Ada  Obi Okafor ")).toBe("AO");
    expect(getInitials("Ada")).toBe("A");
    expect(getInitials(" ")).toBe("?");
    expect(getInitials("", "NA")).toBe("NA");
  });

  it("calculates legacy fees for both providers and respects caps", () => {
    expect(calculateLegacyProviderFee(NaN)).toBe(0);
    expect(calculateLegacyProviderFee(0)).toBe(0);
    expect(calculateLegacyProviderFee(1000)).toBe(15);
    expect(calculateLegacyProviderFee(5000)).toBe(175);
    expect(calculateLegacyProviderFee(1_000_000)).toBe(2000);
    expect(calculateLegacyProviderFee(1000, "flutterwave")).toBe(15);
    expect(calculateLegacyProviderFee(1_000_000, "flutterwave")).toBe(10000);
  });

  it("handles invalid fee settings, rounding and tip values", () => {
    const original = process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;
    try {
      process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = "invalid";
      expect(calculateServiceFee(1000)).toBe(0);
      process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = "2";
      expect(calculateServiceFee(1)).toBe(0);
      expect(calculateProviderFee(1000, "paystack", NaN)).toBe(16);
      expect(calculateProviderFee(1000, "paystack", -1)).toBe(16);
      expect(calculateServiceFee(1_000_000, "flutterwave")).toBe(10_000);
    } finally {
      if (original === undefined)
        delete process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;
      else process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = original;
    }
  });
  it("merges class names with tailwind precedence", () => {
    expect(cn("px-2", "px-4")).toBe("px-4");
  });

  it("formats currency in NGN", () => {
    expect(formatCurrency(1000)).toContain("1,000");
    expect(formatCurrency(1000)).toContain("₦");
  });

  it("calculates service fee from env percentage with cap", () => {
    const original = process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;
    process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = "2";

    expect(calculateServiceFee(1000)).toBe(20);

    expect(calculateServiceFee(1_000_000)).toBe(10_000);

    if (original === undefined) {
      delete process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;
    } else {
      process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = original;
    }
  });

  it("returns configured base URL", () => {
    const original = process.env.NEXT_PUBLIC_BASE_URL;
    process.env.NEXT_PUBLIC_BASE_URL = "https://apps.refreeg.com";

    expect(getBaseURL()).toBe("https://apps.refreeg.com");

    if (original === undefined) {
      delete process.env.NEXT_PUBLIC_BASE_URL;
    } else {
      process.env.NEXT_PUBLIC_BASE_URL = original;
    }
  });

  it("falls back to localhost when base URL is unset", () => {
    const original = process.env.NEXT_PUBLIC_BASE_URL;
    delete process.env.NEXT_PUBLIC_BASE_URL;

    expect(getBaseURL()).toBe("http://localhost:3000");

    if (original === undefined) {
      delete process.env.NEXT_PUBLIC_BASE_URL;
    } else {
      process.env.NEXT_PUBLIC_BASE_URL = original;
    }
  });

  it("adds a https:// scheme when the configured base URL is missing one", () => {
    const original = process.env.NEXT_PUBLIC_BASE_URL;
    process.env.NEXT_PUBLIC_BASE_URL = "apps.refreeg.com";

    expect(getBaseURL()).toBe("https://apps.refreeg.com");

    if (original === undefined) {
      delete process.env.NEXT_PUBLIC_BASE_URL;
    } else {
      process.env.NEXT_PUBLIC_BASE_URL = original;
    }
  });

  it("returns zero fee when service fee percentage is unset", () => {
    const original = process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;
    delete process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;

    expect(calculateServiceFee(10_000)).toBe(0);

    if (original === undefined) {
      delete process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;
    } else {
      process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = original;
    }
  });

  it("returns zero fee when donation amount is zero", () => {
    const original = process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;
    process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = "2";

    expect(calculateServiceFee(0)).toBe(0);

    if (original === undefined) {
      delete process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;
    } else {
      process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = original;
    }
  });

  describe("calculateProviderFee", () => {
    const originalFee = process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;

    afterEach(() => {
      if (originalFee === undefined) {
        delete process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;
      } else {
        process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = originalFee;
      }
    });

    it("grosses up the Flutterwave fee so the creator and platform receive the full target", () => {
      delete process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;

      expect(calculateProviderFee(10_000, "flutterwave")).toBe(
        Math.ceil(10_000 / 0.9785 - 10_000),
      );
    });

    it("grosses up Paystack 1.5% with no flat fee under ₦2,500", () => {
      delete process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;

      expect(calculateProviderFee(1000, "paystack")).toBe(16);
    });

    it("grosses up Paystack 1.5% + ₦100 above ₦2,500", () => {
      delete process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;

      expect(calculateProviderFee(5000, "paystack")).toBe(178);
    });

    it("covers Paystack fee on service fee and tip for ₦100,000 donations", () => {
      process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = "2";

      expect(calculateProviderFee(100_000, "paystack")).toBe(1655);
      expect(calculateProviderFee(100_000, "paystack", 10)).toBe(1655);
    });

    it("defaults to Paystack when no provider is given", () => {
      delete process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;

      expect(calculateProviderFee(1000)).toBe(16);
    });

    it("caps the Paystack fee at ₦2,000", () => {
      process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = "2";

      expect(calculateProviderFee(200_000, "paystack")).toBe(2000);
      expect(calculateProviderFee(1_000_000, "paystack")).toBe(2000);
    });

    it("returns 0 for non-positive or NaN donation amounts", () => {
      process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = "2";

      expect(calculateServiceFee(-1000)).toBe(0);
      expect(calculateServiceFee(Number.NaN)).toBe(0);
      expect(calculateProviderFee(-1000, "paystack")).toBe(0);
      expect(calculateProviderFee(Number.NaN, "flutterwave")).toBe(0);
    });
  });

  describe("independent fee caps", () => {
    const original = process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;

    beforeEach(() => {
      process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = "2";
    });

    afterAll(() => {
      if (original === undefined) {
        delete process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE;
      } else {
        process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = original;
      }
    });

    it.each([1000, 2500, 50_000, 690_000, 5_000_000])(
      "caps each Paystack fee independently for ₦%s",
      (amount) => {
        const total =
          calculateServiceFee(amount, "paystack") +
          calculateProviderFee(amount, "paystack");

        expect(total).toBeLessThanOrEqual(12_000);
        expect(calculateServiceFee(amount, "paystack")).toBe(
          Math.min(Math.round(amount * 0.02), 10_000),
        );
      },
    );

    it("charges ₦12,000 total fees on a ₦690,000 Paystack gift", () => {
      const total =
        calculateServiceFee(690_000, "paystack") +
        calculateProviderFee(690_000, "paystack");

      expect(total).toBe(12_000);
    });

    it("does not reduce the service fee for Flutterwave", () => {
      expect(calculateServiceFee(1_000_000, "flutterwave")).toBe(10_000);
      expect(calculateProviderFee(1_000_000, "flutterwave")).toBe(22_193);
    });

    it("charges provider fee only when no service fee percentage is configured", () => {
      process.env.NEXT_PUBLIC_REFREEG_SERVICE_FEE = "0";

      expect(
        calculateServiceFee(690_000, "paystack") +
          calculateProviderFee(690_000, "paystack"),
      ).toBe(2000);
    });
  });
});
