import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { useDiscoverSearch } from "@/hooks/use-discover-search";

const mockPush = jest.fn();
jest.mock("nextjs-toploader/app", () => ({
  useRouter: () => ({ push: mockPush }),
}));

const searchResponse = (overrides: Record<string, unknown> = {}) => ({
  campaigns: [],
  petitions: [],
  organizations: [],
  totalCount: 0,
  ...overrides,
});

function renderSearch() {
  const client = new QueryClient();
  return renderHook(() => useDiscoverSearch(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}

const jsonResponse = (body: unknown, ok = true) => ({
  ok,
  json: async () => body,
});

describe("useDiscoverSearch (GET /api/search)", () => {
  const originalFetch = global.fetch;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    jest.useRealTimers();
    global.fetch = originalFetch;
  });

  const flush = () =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(1);
    });

  const typeQuery = async (
    result: { current: { setQuery: (v: string) => void } },
    q: string,
  ) => {
    act(() => result.current.setQuery(q));
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    await flush();
  };

  it("fetches the debounced query from the GET route", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(searchResponse({ totalCount: 3 })),
    );

    const { result } = renderSearch();

    await typeQuery(result, "water");

    expect(fetchMock).toHaveBeenCalledWith("/api/search?q=water", {
      signal: expect.any(AbortSignal),
    });
    expect(result.current.results?.totalCount).toBe(3);
    expect(result.current.loading).toBe(false);
  });

  it("aborts the in-flight request when the query changes", async () => {
    fetchMock.mockImplementation(
      (_url: string, init?: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          init?.signal.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError")),
          );
        }),
    );

    const { result } = renderSearch();

    await typeQuery(result, "wa");
    const searchCalls = () =>
      fetchMock.mock.calls.filter(([url]) => String(url).includes("?q="));
    const firstSignal = searchCalls()[0][1].signal as AbortSignal;

    await typeQuery(result, "water");
    expect(searchCalls()).toHaveLength(2);
    expect(firstSignal.aborted).toBe(true);

    expect(result.current.results).toBeNull();
  });

  it("shows the server's error instead of empty results", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ error: "Search failed" }, false),
    );

    const { result } = renderSearch();

    await typeQuery(result, "water");

    expect(result.current.error).toBe("Search failed");
    expect(result.current.results).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  it("shapes the returned records for display", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        searchResponse({
          campaigns: [{ id: "c1", title: "Water", goal: 200, raised: 50 }],
          totalCount: 1,
        }),
      ),
    );

    const { result } = renderSearch();

    await typeQuery(result, "water");

    expect(result.current.results?.campaigns[0]).toMatchObject({
      id: "c1",
      type: "campaign",
      percent: 25,
    });
  });

  it("clears results and loading when the query is emptied", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(searchResponse({ totalCount: 2 })),
    );

    const { result } = renderSearch();

    await typeQuery(result, "water");
    expect(result.current.results?.totalCount).toBe(2);

    await typeQuery(result, "");
    expect(result.current.results).toBeNull();
    expect(result.current.loading).toBe(false);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("opens a selected campaign by its slug, or by id without one", () => {
    const { result } = renderSearch();

    act(() => result.current.selectCause({ id: "c1", slug: "clean-water" }));
    expect(mockPush).toHaveBeenLastCalledWith("/campaigns/clean-water");

    act(() => result.current.selectCause({ id: "c2", slug: null }));
    expect(mockPush).toHaveBeenLastCalledWith("/campaigns/c2");
  });
});
