import { Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import { useQueryState } from "nuqs";
import PaymentVerification from "@/app/campaigns/[id]/payment/verify/page";

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) => <a href={href}>{children}</a>,
}));

jest.mock("nuqs", () => ({
  useQueryState: jest.fn(),
}));

jest.mock("@/actions/donations/gift-actions", () => ({
  getGiftByReference: jest.fn(),
}));

jest.mock("@/components/giving/gift-success", () => ({
  GiftSuccess: () => <div>gift success</div>,
}));

const mockUseQueryState = useQueryState as jest.Mock;

function mockQuery(values: Record<string, string | null>) {
  mockUseQueryState.mockImplementation((key: string) => [values[key] ?? null]);
}

async function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const params = Promise.resolve({ id: "cause-1" });
  await params;
  await act(async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <Suspense fallback={<div>loading page</div>}>
          <PaymentVerification params={params} />
        </Suspense>
      </QueryClientProvider>,
    );
  });
}

describe("payment verification page", () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, verified: false }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it("shows the failed screen for a Flutterwave cancel without calling verify", async () => {
    localStorage.setItem("payment_amount", "2500");
    mockQuery({
      tx_ref: "flw_cancelled",
      provider: "flutterwave",
      status: "cancelled",
    });

    await renderPage();

    expect(
      await screen.findByRole("heading", {
        name: "Your payment didn't go through",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Flutterwave didn't confirm this payment/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/₦2[,.]?500/)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reads the pending Flutterwave amount from storage when the query has no provider", async () => {
    localStorage.setItem("payment_amount", "2500");
    localStorage.setItem("payment_provider", "flutterwave");
    mockQuery({
      tx_ref: "flw_cancelled",
      status: "cancelled",
    });

    await renderPage();

    expect(
      await screen.findByText(/Flutterwave didn't confirm this payment/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/₦2[,.]?500/)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("still verifies when Flutterwave returns a reference without a cancel status", async () => {
    mockQuery({
      tx_ref: "flw_ok",
      provider: "flutterwave",
      status: "successful",
    });

    await renderPage();

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/payments/verify",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({
            reference: "flw_ok",
            provider: "flutterwave",
          }),
        }),
      );
    });
  });

  it("does not verify when the return has no reference", async () => {
    mockQuery({});

    await renderPage();

    expect(
      await screen.findByRole("heading", {
        name: "Your payment didn't go through",
      }),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
