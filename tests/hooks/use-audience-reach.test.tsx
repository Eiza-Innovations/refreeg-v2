import type { ReactNode } from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getAudienceReach } from "@/actions/admin/email-announcement-read-actions";
import { useAudienceReach } from "@/hooks/use-email-admin";
import { spec } from "../helpers/audience";

jest.mock("@/actions/admin/email-actions", () => ({
  getEmailTriggers: jest.fn(),
  setEmailTrigger: jest.fn(),
}));
jest.mock("@/actions/admin/email-announcement-actions", () => ({
  cancelAnnouncement: jest.fn(),
}));
jest.mock("@/actions/admin/email-announcement-preview-actions", () => ({
  previewAnnouncement: jest.fn(),
}));
jest.mock("@/actions/admin/email-announcement-read-actions", () => ({
  getAnnouncement: jest.fn(),
  getAnnouncements: jest.fn(),
  getAudienceReach: jest.fn(),
}));

const mockReach = getAudienceReach as jest.Mock;

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider
    client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
  >
    {children}
  </QueryClientProvider>
);

beforeEach(() => mockReach.mockReset());

describe("useAudienceReach", () => {
  it("reports the count, the limit and the addresses that will not receive it", async () => {
    mockReach.mockResolvedValue({
      success: true,
      data: { count: 2, max: 10_000, unmatched: ["ghost@x.com"] },
    });
    const { result } = renderHook(
      () =>
        useAudienceReach(
          spec({ base: "specific_people", includeEmails: ["a@b.com"] }),
        ),
      { wrapper },
    );
    await waitFor(() => expect(result.current.count).toBe(2));
    expect(result.current.max).toBe(10_000);
    expect(result.current.unmatched).toEqual(["ghost@x.com"]);
  });

  it("says nobody, without asking the server, for a hand-picked list with no addresses", async () => {
    const { result } = renderHook(
      () => useAudienceReach(spec({ base: "specific_people" })),
      { wrapper },
    );
    expect(result.current.count).toBe(0);
    expect(result.current.unmatched).toEqual([]);
    expect(result.current.error).toBeUndefined();
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(mockReach).not.toHaveBeenCalled();
  });

  it("shows the server's message when the audience is invalid", async () => {
    mockReach.mockResolvedValue({
      success: false,
      error: "End date must be on or after the start date",
    });
    const { result } = renderHook(() => useAudienceReach(spec()), { wrapper });
    await waitFor(() =>
      expect(result.current.error).toBe(
        "End date must be on or after the start date",
      ),
    );
    expect(result.current.count).toBeNull();
  });
});
