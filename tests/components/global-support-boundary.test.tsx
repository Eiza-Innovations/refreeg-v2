/**
 * @jest-environment jsdom
 */
import { act, render, screen } from "@testing-library/react";
import { GlobalSupportBoundary } from "@/components/engagement/GlobalSupportBoundary";
import { reportClientError } from "@/lib/api/client-error-reporter";

jest.mock("@/lib/api/client-error-reporter", () => ({
  reportClientError: jest.fn(),
}));
jest.mock("@/components/engagement/ErrorPageLayout", () => ({
  ErrorPageLayout: () => <p>error screen</p>,
}));
jest.mock("@/components/engagement/SupportErrorCta", () => ({
  SupportErrorCta: () => null,
}));

function Broken(): never {
  throw new Error("render failed");
}

describe("GlobalSupportBoundary", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "error").mockImplementation(() => {});
  });

  it.each([
    [
      "unhandledrejection",
      { reason: new TypeError("Load failed") },
      "unhandled-rejection",
    ],
    ["error", { error: new Error("click failed"), message: "x" }, "window"],
  ])("keeps the page and reports on %s", (event, detail, type) => {
    render(
      <GlobalSupportBoundary>
        <p>my page</p>
      </GlobalSupportBoundary>,
    );

    act(() => {
      window.dispatchEvent(Object.assign(new Event(event), detail));
    });

    expect(screen.getByText("my page")).toBeTruthy();
    expect(screen.queryByText("error screen")).toBeNull();
    expect(reportClientError).toHaveBeenCalledWith(expect.any(Error), { type });
  });

  it("keeps the reload guard when the page mounts again", () => {
    sessionStorage.setItem("refreeg:chunk-reload-at", String(Date.now()));

    render(
      <GlobalSupportBoundary>
        <p>my page</p>
      </GlobalSupportBoundary>,
    );

    expect(sessionStorage.getItem("refreeg:chunk-reload-at")).not.toBeNull();
  });

  it("shows the error screen when rendering fails", () => {
    render(
      <GlobalSupportBoundary>
        <Broken />
      </GlobalSupportBoundary>,
    );

    expect(screen.getByText("error screen")).toBeTruthy();
  });
});
