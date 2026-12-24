import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WishlistGiftClaimCard } from "@/components/giving/wishlist-gift-claim-card";
import {
  claimWishlistGifts,
  requestWishlistGiftClaim,
} from "@/actions/wishlists/wishlist-claim-actions";

const mockRefresh = jest.fn();
jest.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh }),
}));
jest.mock("@/actions/wishlists/wishlist-claim-actions", () => ({
  claimWishlistGifts: jest.fn(),
  requestWishlistGiftClaim: jest.fn(),
}));

const mockRequest = jest.mocked(requestWishlistGiftClaim);
const mockClaim = jest.mocked(claimWishlistGifts);

beforeEach(() => {
  jest.clearAllMocks();
  mockRequest.mockResolvedValue({ success: true });
  mockClaim.mockResolvedValue({ success: true, count: 2 });
});

function renderCard() {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <WishlistGiftClaimCard />
    </QueryClientProvider>,
  );
}

it("requests email confirmation and refreshes giving history only after a successful claim", async () => {
  renderCard();
  expect(
    screen.queryByLabelText("Email confirmation code"),
  ).not.toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: "Email me a claim code" }),
  );
  const input = await screen.findByLabelText("Email confirmation code");
  expect(mockRequest).toHaveBeenCalledTimes(1);
  expect(mockRefresh).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("button", { name: "Confirm and claim gifts" }),
  );
  expect(mockClaim).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: "0123456789abcdef" } });
  fireEvent.click(
    screen.getByRole("button", { name: "Confirm and claim gifts" }),
  );
  await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));
  expect(mockClaim).toHaveBeenCalledWith(
    { code: "0123456789abcdef" },
    expect.anything(),
  );
  expect(
    screen.getByText("2 guest gifts added to your giving history."),
  ).toBeInTheDocument();
});
