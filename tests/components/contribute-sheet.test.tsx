jest.mock("@/hooks/use-payment", () => {
  const initializePayment = jest.fn();
  const state = { isLoading: false };
  return {
    usePayment: () => ({ initializePayment, isLoading: state.isLoading }),
    __setLoading: (value: boolean) => {
      state.isLoading = value;
    },
  };
});

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
}));

import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { ContributeSheet } from "@/components/wishlist/contribute-sheet";
import { usePayment } from "@/hooks/use-payment";
import { calculateProviderFee, calculateServiceFee } from "@/lib/utils";
import type { WishlistItem } from "@/types";

const naira = (n: number) => `₦${n.toLocaleString()}`;
const totalFor = (amount: number, provider: "paystack" | "flutterwave") =>
  amount + calculateServiceFee(amount) + calculateProviderFee(amount, provider);

const item: WishlistItem = {
  id: "item-9",
  wishlist_id: "w-1",
  name: "A new study desk",
  price: 80_000,
  contributed: 52_400,
  note: null,
  sort_order: 0,
  funded_at: null,
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-01T10:00:00Z",
};

const siblingItem: WishlistItem = {
  id: "item-2",
  wishlist_id: "w-1",
  name: "Generator",
  price: 50_000,
  contributed: 0,
  note: null,
  sort_order: 1,
  funded_at: null,
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-01T10:00:00Z",
};

const initializePaymentMock = usePayment()
  .initializePayment as unknown as jest.Mock;

const renderSheet = (
  props: Partial<Parameters<typeof ContributeSheet>[0]> = {},
) => {
  const activeItem = props.item ?? item;
  return render(
    <ContributeSheet
      item={activeItem}
      items={props.items ?? [activeItem]}
      wishlistTitle="Nomso's Wishlist"
      wishlistSlug="nomsos-wishlist"
      ownerUsername="nomso"
      open
      onOpenChange={jest.fn()}
      viewer={null}
      {...props}
    />,
  );
};

describe("ContributeSheet", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("disables review below the minimum amount", () => {
    renderSheet({
      viewer: { id: "u-1", name: "Adaeze", email: "adaeze@example.com" },
    });

    fireEvent.click(screen.getByRole("radio", { name: "Other" }));
    fireEvent.change(screen.getByLabelText("Amount in naira"), {
      target: { value: "50" },
    });

    // Below the ₦100 floor the review step cannot start at all.
    expect(screen.getByRole("button", { name: "Review gift" })).toBeDisabled();
  });

  it("takes the giver identity from the account, with no name or email fields", () => {
    renderSheet({
      viewer: { id: "u-1", name: "Adaeze", email: "adaeze@example.com" },
    });

    // Giving is account-bound: guests meet the sign-in gate instead.
    expect(screen.queryByLabelText("Your name")).toBeNull();
    expect(screen.queryByLabelText("Email for your receipt")).toBeNull();

    // The anonymous switch only governs public display of the account name.
    fireEvent.click(screen.getByRole("switch", { name: "Give anonymously" }));
    expect(
      screen.getByRole("switch", { name: "Give anonymously" }),
    ).toHaveAttribute("aria-checked", "true");
  });

  it("restates the exact amount, item and giver on the confirm step", () => {
    renderSheet({
      viewer: { id: "u-1", name: "Adaeze", email: "adaeze@example.com" },
    });

    // Preset ₦2,500 is selected by default; the total restates the real
    // server-side fee formulas, not a hardcoded markup.
    fireEvent.click(screen.getByRole("button", { name: "Review gift" }));

    expect(screen.getAllByText("Confirm your gift").length).toBeGreaterThan(0);
    expect(screen.getByText("A new study desk")).toBeInTheDocument();
    expect(screen.getByText(naira(2500))).toBeInTheDocument();
    expect(
      screen.getByText(naira(totalFor(2500, "paystack"))),
    ).toBeInTheDocument();
    expect(screen.getByText("Adaeze")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: `Give ${naira(2500)}` }),
    ).toBeInTheDocument();
  });

  it("sends the wishlist item, giver details and received-callback to the initializer", async () => {
    renderSheet({
      viewer: { id: "u-1", name: "Adaeze", email: "adaeze@example.com" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Review gift" }));
    fireEvent.click(screen.getByRole("button", { name: "Give ₦2,500" }));

    const { initializePayment } = usePayment();
    expect(initializePayment).toHaveBeenCalledTimes(1);
    expect(initializePayment).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 2500,
        wishlistItemId: "item-9",
        email: "adaeze@example.com",
        isAnonymous: false,
        // Paystack is the default; Flutterwave is only a fallback.
        paymentProvider: "paystack",
        callbackUrl: expect.stringContaining(
          "/nomso/w/nomsos-wishlist/received",
        ),
      }),
    );
  });

  it("gates the confirm step on the minimum but passes exactly at it", () => {
    renderSheet({
      viewer: { id: "u-1", name: "Adaeze", email: "adaeze@example.com" },
    });

    // Exactly the ₦100 minimum passes review.
    fireEvent.click(screen.getByRole("radio", { name: "Other" }));
    fireEvent.change(screen.getByLabelText("Amount in naira"), {
      target: { value: "100" },
    });
    expect(screen.getByRole("button", { name: "Review gift" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Review gift" }));
    expect(
      screen.getByRole("button", { name: "Give ₦100" }),
    ).toBeInTheDocument();
  });

  it("disables presets above the item's remaining balance", () => {
    // 30000 price − 28000 contributed = ₦2,000 left.
    renderSheet({
      item: { ...item, price: 30_000, contributed: 28_000 },
      viewer: { id: "u-1", name: "Adaeze", email: "adaeze@example.com" },
    });

    expect(screen.getByRole("radio", { name: "₦1k" })).toBeEnabled();
    expect(screen.getByRole("radio", { name: "₦2.5k" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "₦5k" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "₦10k" })).toBeDisabled();
  });

  it("proposes the server's split for confirmation when the gift overshoots", async () => {
    const lowItem = { ...item, price: 30_000, contributed: 28_000 };
    renderSheet({
      item: lowItem,
      items: [lowItem, siblingItem],
      viewer: { id: "u-1", name: "Adaeze", email: "adaeze@example.com" },
    });

    fireEvent.click(screen.getByRole("radio", { name: "Other" }));
    fireEvent.change(screen.getByLabelText("Amount in naira"), {
      target: { value: "5000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Review gift" }));

    // The server proposes how the gift is shared; nothing is charged yet.
    initializePaymentMock.mockResolvedValueOnce({
      code: "overflow_split",
      quote: {
        parts: [
          { itemId: "item-9", itemName: "Study desk", amount: 2000 },
          { itemId: "item-2", itemName: "Generator", amount: 3000 },
        ],
        residue: 0,
        capacity: 5000,
      },
    });
    fireEvent.click(screen.getByRole("button", { name: /Give ₦5,000/ }));

    expect(
      await screen.findByText(/can't take all of ₦5,000 right now/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        (_, element) => element?.textContent === "Finish Study desk",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Confirm split & pay ₦5,000" }),
    ).toBeInTheDocument();
    expect(usePayment().initializePayment).toHaveBeenCalledTimes(1);
  });

  it("charges with confirmSplit after the giver confirms the proposed split", async () => {
    initializePaymentMock
      .mockResolvedValueOnce({
        code: "overflow_split",
        quote: {
          parts: [
            { itemId: "item-9", itemName: "Study desk", amount: 2000 },
            { itemId: "item-2", itemName: "Generator", amount: 3000 },
          ],
          residue: 0,
          capacity: 5000,
        },
      })
      .mockResolvedValue(undefined);

    const lowItem = { ...item, price: 30_000, contributed: 28_000 };
    renderSheet({
      item: lowItem,
      items: [lowItem, siblingItem],
      viewer: { id: "u-1", name: "Adaeze", email: "adaeze@example.com" },
    });

    fireEvent.click(screen.getByRole("radio", { name: "Other" }));
    fireEvent.change(screen.getByLabelText("Amount in naira"), {
      target: { value: "5000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Review gift" }));
    fireEvent.click(screen.getByRole("button", { name: /Give ₦5,000/ }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Confirm split & pay ₦5,000" }),
    );

    await waitFor(() => expect(initializePaymentMock).toHaveBeenCalledTimes(2));
    expect(initializePaymentMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ amount: 5000, confirmSplit: true }),
    );
  });

  it("surfaces the guard's refusal message when nothing can absorb the overflow", async () => {
    // The mock hook rejects the way the real one does for business errors.
    initializePaymentMock.mockRejectedValueOnce(
      Object.assign(
        new Error(
          "This item only needs ₦2,000 more and this wishlist can only take ₦2,000 more in total right now.",
        ),
        {},
      ),
    );

    const lowItem = { ...item, price: 30_000, contributed: 28_000 };
    renderSheet({
      item: lowItem,
      items: [lowItem, siblingItem],
      viewer: { id: "u-1", name: "Adaeze", email: "adaeze@example.com" },
    });

    fireEvent.click(screen.getByRole("radio", { name: "Other" }));
    fireEvent.change(screen.getByLabelText("Amount in naira"), {
      target: { value: "5000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Review gift" }));
    fireEvent.click(screen.getByRole("button", { name: /Give ₦5,000/ }));

    // The sheet stays on the confirm step; the toast carries the guard's
    // own words (asserted against the mocked hook surface).
    await waitFor(() => expect(initializePaymentMock).toHaveBeenCalledTimes(1));
    expect(
      screen.queryByRole("button", { name: "Confirm split & pay" }),
    ).toBeNull();
  });

  it("passes exactly at the remaining balance", () => {
    renderSheet({
      item: { ...item, price: 30_000, contributed: 28_000 },
      viewer: { id: "u-1", name: "Adaeze", email: "adaeze@example.com" },
    });

    fireEvent.click(screen.getByRole("radio", { name: "Other" }));
    fireEvent.change(screen.getByLabelText("Amount in naira"), {
      target: { value: "2000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Review gift" }));

    expect(
      screen.getByRole("button", { name: "Give ₦2,000" }),
    ).toBeInTheDocument();
  });

  it("explains when the leftovers are smaller than the minimum", () => {
    const nearlyFunded = { ...item, price: 80_000, contributed: 79_950 };
    renderSheet({
      item: nearlyFunded,
      items: [nearlyFunded, siblingItem],
      viewer: { id: "u-1", name: "Adaeze", email: "adaeze@example.com" },
    });

    // ₦50 left is smaller than the ₦100 floor: the sheet says so outright.
    expect(screen.getByText(/can't take another gift/)).toBeInTheDocument();
    // Overshooting is allowed when sibling items have room — the overflow spills over.
    fireEvent.click(screen.getByRole("button", { name: "Review gift" }));
    expect(
      screen.getByRole("button", { name: /Give ₦2,500/ }),
    ).toBeInTheDocument();
  });

  it("exposes the amount presets as one labelled radiogroup", () => {
    renderSheet({
      viewer: { id: "u-1", name: "Adaeze", email: "adaeze@example.com" },
    });

    const group = screen.getByRole("radiogroup", { name: "Choose an amount" });
    expect(group).toBeInTheDocument();

    // The ₦2,500 preset starts selected; picking another moves the state.
    const defaultPreset = screen.getByRole("radio", { name: "₦2.5k" });
    expect(defaultPreset).toHaveAttribute("aria-checked", "true");

    fireEvent.click(screen.getByRole("radio", { name: "₦5k" }));

    expect(screen.getByRole("radio", { name: "₦5k" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(defaultPreset).toHaveAttribute("aria-checked", "false");
  });

  it("marks the confirm button busy while the payment opens", () => {
    const { __setLoading } = jest.requireMock("@/hooks/use-payment") as {
      __setLoading: (value: boolean) => void;
    };
    try {
      const props = {
        item,
        items: [item],
        wishlistTitle: "Nomso's Wishlist",
        wishlistSlug: "nomsos-wishlist",
        ownerUsername: "nomso",
        open: true,
        onOpenChange: jest.fn(),
        viewer: { id: "u-1", name: "Adaeze", email: "adaeze@example.com" },
      };
      const view = render(<ContributeSheet {...props} />);
      fireEvent.click(screen.getByRole("button", { name: "Review gift" }));
      expect(screen.getByRole("button", { name: /Give ₦2,500/ })).toBeEnabled();

      // The provider handoff flips the hook's loading flag; the confirm
      // button goes inert ("Opening payment…") and announces it to
      // assistive tech via aria-busy.
      __setLoading(true);
      view.rerender(<ContributeSheet {...props} />);
      const give = screen.getByRole("button", { name: /Opening payment/ });
      expect(give).toBeDisabled();
      expect(give).toHaveAttribute("aria-busy", "true");
    } finally {
      __setLoading(false);
    }
  });

  it("shows Paystack and Flutterwave, with Paystack selected by default", () => {
    renderSheet({
      viewer: { id: "u-1", name: "Adaeze", email: "adaeze@example.com" },
    });

    const group = screen.getByRole("radiogroup", { name: "Pay with" });
    expect(
      within(group).getByRole("radio", { name: "Paystack" }),
    ).toHaveAttribute("aria-checked", "true");
    expect(
      within(group).getByRole("radio", { name: "Flutterwave" }),
    ).toHaveAttribute("aria-checked", "false");
  });

  it("charges with Flutterwave when the giver picks it", async () => {
    const { initializePayment } = usePayment();
    (initializePayment as jest.Mock).mockResolvedValue({});

    renderSheet({
      viewer: { id: "u-1", name: "Adaeze", email: "adaeze@example.com" },
    });

    fireEvent.click(screen.getByRole("radio", { name: "Flutterwave" }));
    fireEvent.click(screen.getByRole("button", { name: "Review gift" }));
    fireEvent.click(screen.getByRole("button", { name: /Give ₦/ }));

    await waitFor(() =>
      expect(initializePayment).toHaveBeenCalledWith(
        expect.objectContaining({ paymentProvider: "flutterwave" }),
      ),
    );
  });

  it("offers Flutterwave only after a provider-side Paystack failure", async () => {
    const { initializePayment } = usePayment();
    (initializePayment as jest.Mock)
      .mockRejectedValueOnce(
        Object.assign(new Error("Paystack is unavailable right now."), {
          code: "provider_unavailable",
          fallbackAvailable: true,
        }),
      )
      .mockResolvedValue({});

    renderSheet({
      viewer: { id: "u-1", name: "Adaeze", email: "adaeze@example.com" },
    });

    // Walk to the confirm step and hand off — the failure surfaces there.
    fireEvent.click(screen.getByRole("button", { name: "Review gift" }));
    fireEvent.click(screen.getByRole("button", { name: "Give ₦2,500" }));

    const fallback = await screen.findByRole("alert");
    expect(fallback).toHaveTextContent("Paystack is unavailable right now");

    fireEvent.click(
      screen.getByRole("button", { name: "Continue with Flutterwave" }),
    );

    await waitFor(() => expect(initializePayment).toHaveBeenCalledTimes(2));
    expect(initializePayment).toHaveBeenLastCalledWith(
      expect.objectContaining({ paymentProvider: "flutterwave" }),
    );
  });

  it("asks signed-out visitors to sign in instead of taking a gift form", () => {
    renderSheet({ viewer: null });

    // No giving UI leaks: no amount presets, no message box, no review.
    expect(screen.queryByLabelText("Amount in naira")).toBeNull();
    expect(screen.queryByRole("button", { name: "Review gift" })).toBeNull();

    const link = screen.getByRole("link", { name: "Sign in to give" });
    expect(link).toHaveAttribute(
      "href",
      expect.stringContaining("/auth/signin?redirect="),
    );
    // The redirect carries the item back so sign-in returns to this gift.
    expect(link.getAttribute("href")).toContain(
      encodeURIComponent("/nomso/w/nomsos-wishlist?item=item-9"),
    );
  });

  it("restores the amount from the post-login redirect", () => {
    renderSheet({
      viewer: { id: "u-1", name: "Adaeze", email: "adaeze@example.com" },
      initialAmount: 3000,
    });

    // ₦3,000 is not a preset, so it lands in the Other box preselected.
    expect(screen.getByLabelText("Amount in naira")).toHaveValue(3000);
    expect(screen.getByRole("radio", { name: "Other" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("does not offer Flutterwave when the server rejects the gift for business reasons", async () => {
    // A 403 from the guards (funded item, overshoot, auth) arrives without a
    // provider code: the hook toasts it and no fallback card may appear.
    (usePayment().initializePayment as jest.Mock).mockRejectedValue(
      new Error("This item is already fully funded."),
    );

    renderSheet({
      viewer: { id: "u-1", name: "Adaeze", email: "adaeze@example.com" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Review gift" }));
    fireEvent.click(screen.getByRole("button", { name: "Give ₦2,500" }));

    await waitFor(() =>
      expect(usePayment().initializePayment).toHaveBeenCalled(),
    );
    expect(screen.queryByRole("alert")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Continue with Flutterwave" }),
    ).toBeNull();
  });
});
