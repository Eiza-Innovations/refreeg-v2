import {
  newBreetCheckoutLabel,
  signBreetCheckout,
  verifyBreetCheckout,
} from "@/lib/payments/breet-checkout";
import { parseBreetLabel } from "@/lib/payments/breet";

const secret = "test-secret";
const checkout = {
  causeId: "cause",
  donorId: null,
  address: "address",
  startedAt: 1000,
};

describe("Breet checkout isolation", () => {
  it("creates unique labels while preserving legacy attribution", () => {
    const a = newBreetCheckoutLabel("guest", "cause");
    const b = newBreetCheckoutLabel("guest", "cause");
    expect(a).not.toBe(b);
    expect(parseBreetLabel(`Partner_${a}`)).toEqual({
      donorId: null,
      causeId: "cause",
    });
  });
  it("verifies signed checkout details", () => {
    expect(
      verifyBreetCheckout(signBreetCheckout(checkout, secret), secret, 2000),
    ).toEqual(checkout);
  });
  it("rejects tampering, wrong secrets and expired tokens", () => {
    const token = signBreetCheckout(checkout, secret);
    expect(verifyBreetCheckout(token + "x", secret, 2000)).toBeNull();
    expect(verifyBreetCheckout(token, "wrong", 2000)).toBeNull();
    expect(verifyBreetCheckout(token, secret, 1000 + 86400001)).toBeNull();
  });
});
