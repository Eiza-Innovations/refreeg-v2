jest.mock("@/actions/petitions/sign-petition-actions", () => ({
  signPetitionQuick: jest.fn(),
}));

jest.mock("@/hooks/use-toast", () => ({
  toast: jest.fn(),
}));

import { createElement, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, act, waitFor } from "@testing-library/react";
import { signPetitionQuick } from "@/actions/petitions/sign-petition-actions";
import { toast } from "@/hooks/use-toast";
import { useRouter } from "next/navigation";
import { useSignature } from "@/hooks/use-signature";

const mockSign = signPetitionQuick as jest.Mock;
const mockToast = toast as jest.Mock;
const mockRefresh = jest.fn();

const input = {
  petitionId: "petition-1",
  name: "Jane",
  email: "jane@example.com",
  message: "Support",
  isAnonymous: false,
};

const renderSignature = () => {
  const client = new QueryClient();
  return renderHook(() => useSignature(), {
    wrapper: ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client }, children),
  });
};

describe("useSignature", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useRouter as jest.Mock).mockReturnValue({ refresh: mockRefresh });
  });

  it("returns isLoading and createUserSignature", () => {
    const { result } = renderSignature();

    expect(result.current.isLoading).toBe(false);
    expect(typeof result.current.createUserSignature).toBe("function");
  });

  it("creates signature, shows success toast, and refreshes router", async () => {
    mockSign.mockResolvedValue({ data: {}, error: null });
    const { result } = renderSignature();

    let success: boolean | undefined;
    await act(async () => {
      success = await result.current.createUserSignature(input);
    });

    expect(success).toBe(true);
    expect(mockSign.mock.calls[0][0]).toEqual(input);
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Thank you for your signature!" }),
    );
    expect(mockRefresh).toHaveBeenCalled();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
  });

  it("shows the reason when signing is refused", async () => {
    mockSign.mockResolvedValue({
      data: null,
      error: "You have already signed this petition",
    });
    const { result } = renderSignature();

    let success: boolean | undefined;
    await act(async () => {
      success = await result.current.createUserSignature(input);
    });

    expect(success).toBe(false);
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Unable to process signature",
        description: "You have already signed this petition",
        variant: "destructive",
      }),
    );
  });
});
