jest.mock("@/hooks/use-payment", () => {
  const initializePayment = jest.fn();
  return {
    usePayment: () => ({
      initializePayment,
      isLoading: false,
      error: null,
      verifyPayment: jest.fn(),
      initializePledgeCheckout: jest.fn(),
    }),
  };
});

jest.mock("@/actions/causes/cause-actions", () => ({
  getQuickDonateProps: jest.fn(),
}));

jest.mock("@/lib/campaign-analytics/track-funnel", () => ({
  trackFunnelStep: jest.fn(),
}));

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { GiveModal } from "@/components/discover/give-modal";
import { usePayment } from "@/hooks/use-payment";
import { getQuickDonateProps } from "@/actions/causes/cause-actions";
import { calculateProviderFee, calculateServiceFee } from "@/lib/utils";

const quickProps = {
  causeId: "cause-1",
  causeSlug: "clean-water",
  causeTitle: "Clean water for Itoko",
  causeImage: null,
  causeMultimedia: [],
  goal: 1_000_000,
  raised: 250_000,
  subaccount: "ACCT_owner",
  orgName: "Hope Foundation",
  orgVerified: true,
  defaultName: "",
  defaultEmail: "giver@example.com",
  defaultAnonymous: false,
  userId: "user-1",
  paused: false,
};

const renderModal = () =>
  render(<GiveModal causeId="cause-1" open onOpenChange={jest.fn()} />);

beforeEach(() => {
  jest.clearAllMocks();
  (getQuickDonateProps as jest.Mock).mockResolvedValue(quickProps);
});

describe("GiveModal (Paystack and Flutterwave side by side)", () => {
  it("shows both providers and charges with Paystack by default", async () => {
    (usePayment().initializePayment as jest.Mock).mockResolvedValue({});

    renderModal();
    const giveButton = await screen.findByRole("button", {
      name: "Give ₦5,000",
    });

    expect(screen.getByRole("radio", { name: "Paystack" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(screen.getByRole("radio", { name: "Flutterwave" })).toHaveAttribute(
      "aria-checked",
      "false",
    );

    fireEvent.click(giveButton);

    const { initializePayment } = usePayment();
    await waitFor(() => expect(initializePayment).toHaveBeenCalledTimes(1));
    expect(initializePayment).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 5000,
        paymentProvider: "paystack",
        // The fee preview and the payload agree on the Paystack formula.
        serviceFee: calculateServiceFee(5000, "paystack"),
        subaccounts: [{ subaccount: "ACCT_owner", share: 500000 }],
      }),
    );
  });

  it("charges with Flutterwave and its own fee formula when picked", async () => {
    (usePayment().initializePayment as jest.Mock).mockResolvedValue({});

    renderModal();
    await screen.findByRole("button", { name: "Give ₦5,000" });
    fireEvent.click(screen.getByRole("radio", { name: "Flutterwave" }));
    fireEvent.click(screen.getByRole("button", { name: /Give ₦/ }));

    const { initializePayment } = usePayment();
    await waitFor(() => expect(initializePayment).toHaveBeenCalledTimes(1));
    expect(initializePayment).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 5000,
        paymentProvider: "flutterwave",
        serviceFee: calculateServiceFee(5000, "flutterwave"),
        subaccounts: [],
      }),
    );
  });

  it("previews the Paystack fee total on the form", async () => {
    renderModal();
    await screen.findByRole("button", { name: "Give ₦5,000" });

    const serviceFee = calculateServiceFee(5000, "paystack");
    const providerFee = calculateProviderFee(5000, "paystack");
    const total = 5000 + serviceFee + providerFee;
    const fees = serviceFee + providerFee;

    expect(
      screen.getByText(
        `₦${total.toLocaleString()} total, including ₦${fees.toLocaleString()} in fees`,
      ),
    ).toBeInTheDocument();
  });
  it("does not offer Flutterwave when initialization fails on the client side", async () => {
    (usePayment().initializePayment as jest.Mock).mockRejectedValue(
      Object.assign(new Error("Failed to initialize payment"), {
        code: "provider_unavailable",
        fallbackAvailable: false,
      }),
    );

    renderModal();
    fireEvent.click(await screen.findByRole("button", { name: "Give ₦5,000" }));

    await waitFor(() =>
      expect(usePayment().initializePayment).toHaveBeenCalled(),
    );
    expect(screen.queryByRole("alert")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Continue with Flutterwave" }),
    ).toBeNull();
  });

  it("offers Flutterwave only after a provider-side Paystack failure, and switches on confirmation", async () => {
    const { initializePayment } = usePayment();
    (initializePayment as jest.Mock)
      .mockRejectedValueOnce(
        Object.assign(new Error("Paystack is unavailable right now."), {
          code: "provider_unavailable",
          fallbackAvailable: true,
        }),
      )
      .mockResolvedValue({});

    renderModal();
    fireEvent.click(await screen.findByRole("button", { name: "Give ₦5,000" }));

    // The fallback card appears and explains the situation.
    const fallback = await screen.findByRole("alert");
    expect(fallback).toHaveTextContent("Paystack is unavailable right now");

    fireEvent.click(
      screen.getByRole("button", { name: "Continue with Flutterwave" }),
    );

    await waitFor(() => expect(initializePayment).toHaveBeenCalledTimes(2));
    expect(initializePayment).toHaveBeenLastCalledWith(
      expect.objectContaining({
        amount: 5000,
        paymentProvider: "flutterwave",
        // No Paystack subaccount may reach Flutterwave.
        subaccounts: [],
      }),
    );
  });

  it("lets the giver retry Paystack from the fallback card", async () => {
    const { initializePayment } = usePayment();
    (initializePayment as jest.Mock)
      .mockRejectedValueOnce(
        Object.assign(new Error("Paystack is unavailable right now."), {
          code: "provider_unavailable",
          fallbackAvailable: true,
        }),
      )
      .mockResolvedValue({});

    renderModal();
    fireEvent.click(await screen.findByRole("button", { name: "Give ₦5,000" }));
    await screen.findByRole("alert");

    fireEvent.click(screen.getByRole("button", { name: "Try Paystack again" }));

    await waitFor(() => expect(initializePayment).toHaveBeenCalledTimes(2));
    expect(initializePayment).toHaveBeenLastCalledWith(
      expect.objectContaining({ paymentProvider: "paystack" }),
    );
  });
});
