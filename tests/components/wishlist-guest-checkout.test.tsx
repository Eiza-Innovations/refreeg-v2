import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ContributeSheet } from "@/components/wishlist/contribute-sheet";
import type { WishlistItem } from "@/types";

const mockInitializePayment = jest.fn();
const mockRememberAbandonedGift = jest.fn();

jest.mock("@/hooks/use-payment", () => ({
  usePayment: () => ({
    initializePayment: mockInitializePayment,
    isLoading: false,
  }),
}));
jest.mock("@/lib/wishlist/gift-reminder", () => ({
  rememberAbandonedGift: (...args: unknown[]) =>
    mockRememberAbandonedGift(...args),
}));
jest.mock("@/components/giving/provider-picker", () => ({
  ProviderPicker: () => null,
}));

const item: WishlistItem = {
  id: "item-1",
  wishlist_id: "wishlist-1",
  name: "Study desk",
  price: 80_000,
  contributed: 0,
  note: null,
  sort_order: 0,
  funded_at: null,
  created_at: "2026-11-01T00:00:00Z",
  updated_at: "2026-11-01T00:00:00Z",
};

function renderCheckout(
  viewer: Parameters<typeof ContributeSheet>[0]["viewer"] = null,
) {
  return render(
    <ContributeSheet
      item={item}
      items={[item]}
      wishlistTitle="My wishlist"
      wishlistSlug="my-wishlist"
      ownerUsername="owner"
      open
      onOpenChange={jest.fn()}
      viewer={viewer}
      initialAmount={2500}
    />,
  );
}

describe("guest wishlist checkout", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockInitializePayment.mockResolvedValue(undefined);
  });

  it("opens the form without a sign-in gate and validates donor details", async () => {
    renderCheckout();
    expect(screen.queryByText("Sign in to give")).not.toBeInTheDocument();
    const signIn = screen.getByRole("link", { name: "Sign in" });
    expect(signIn.getAttribute("href")).toContain("/auth/signin?");
    expect(
      screen.getByText(/claim this gift later from My giving/),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Review gift" }));
    expect(screen.getByText("Name is required.")).toBeInTheDocument();
    expect(mockInitializePayment).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Your name"), {
      target: { value: "Guest Giver" },
    });
    fireEvent.change(screen.getByLabelText("Email for your receipt"), {
      target: { value: "guest@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Review gift" }));
    expect(screen.getByText("guest@example.com")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Give ₦/ }));

    await waitFor(() =>
      expect(mockInitializePayment).toHaveBeenCalledWith(
        expect.objectContaining({
          wishlistItemId: item.id,
          amount: 2500,
          email: "guest@example.com",
          full_name: "Guest Giver",
          id: undefined,
          isAnonymous: false,
        }),
      ),
    );
  });

  it("allows anonymous gifts but still requires a receipt email", async () => {
    renderCheckout();
    fireEvent.click(screen.getByRole("switch", { name: "Give anonymously" }));
    expect(screen.queryByLabelText("Your name")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Email for your receipt"), {
      target: { value: "guest@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Review gift" }));
    fireEvent.click(screen.getByRole("button", { name: /Give ₦/ }));

    await waitFor(() =>
      expect(mockInitializePayment).toHaveBeenCalledWith(
        expect.objectContaining({
          full_name: "",
          email: "guest@example.com",
          isAnonymous: true,
        }),
      ),
    );
  });

  it("does not ask signed-in donors to re-enter available details", () => {
    renderCheckout({
      id: "giver-1",
      name: "Ada",
      email: "ada@example.com",
    });
    expect(screen.queryByLabelText("Your name")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Sign in" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText("Email for your receipt"),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Review gift" }));
    expect(screen.getByText("Ada")).toBeInTheDocument();
  });
});
