jest.mock("@/lib/payments/geo-region", () => ({
  fetchGeoRegion: jest.fn().mockResolvedValue(null),
  detectInternationalTimezoneFallback: jest.fn(() => false),
}));

jest.mock("@/hooks/use-toast", () => ({
  toast: jest.fn(),
}));

import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "nextjs-toploader/app";
import { usePaymentProviderSelect } from "@/hooks/use-payment";

const mockReplace = jest.fn();
const mockPush = jest.fn();
let currentQuery = "causeId=cause-1";

function createWrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  };
}

describe("usePaymentProviderSelect", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
    sessionStorage.clear();
    currentQuery = "causeId=cause-1";
    // nextjs-toploader/app returns a new object each render while memoizing replace/push.
    (useRouter as jest.Mock).mockImplementation(() => ({
      replace: mockReplace,
      push: mockPush,
    }));
    (useSearchParams as jest.Mock).mockImplementation(
      () => new URLSearchParams(currentQuery),
    );
  });

  it("loads pending_payment_data once without looping when useRouter returns a new object each render", async () => {
    sessionStorage.setItem(
      "pending_payment_data",
      JSON.stringify({
        amount: 5000,
        serviceFee: 100,
        causeId: "cause-1",
        message: "",
        isAnonymous: false,
        subaccounts: [],
      }),
    );
    const getItemSpy = jest.spyOn(Storage.prototype, "getItem");

    const { result } = renderHook(() => usePaymentProviderSelect(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.txData?.amount).toBe(5000);
    });
    expect(getItemSpy).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("redirects back to the campaign when pending_payment_data is missing", async () => {
    renderHook(() => usePaymentProviderSelect(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledTimes(1);
      expect(mockReplace).toHaveBeenCalledWith("/campaigns/cause-1");
    });
  });

  it("clears malformed pending_payment_data and redirects to /causes when causeId is absent", async () => {
    currentQuery = "";
    sessionStorage.setItem("pending_payment_data", "{not-json");

    renderHook(() => usePaymentProviderSelect(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledTimes(1);
      expect(mockReplace).toHaveBeenCalledWith("/causes");
    });
    expect(sessionStorage.getItem("pending_payment_data")).toBeNull();
  });
});
