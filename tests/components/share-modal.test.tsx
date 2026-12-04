/**
 * @jest-environment jsdom
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { saveCauseShare } from "@/actions/causes/cause-actions";
import { createShortUrl } from "@/actions/users/url-actions";
import { ShareModal } from "@/components/engagement/ShareModal";
import { useAuth } from "@/hooks/use-auth";

jest.mock("@/actions/users/url-actions", () => ({ createShortUrl: jest.fn() }));
jest.mock("@/actions/causes/cause-actions", () => ({
  saveCauseShare: jest.fn(),
}));
jest.mock("@/hooks/use-auth", () => ({ useAuth: jest.fn() }));
jest.mock("@/hooks/use-profile", () => ({
  useProfile: () => ({ profile: undefined }),
}));

const create = createShortUrl as jest.Mock;
const auth = useAuth as jest.Mock;
const url = "https://www.refreeg.com/petitions/p1";

function renderModals(entityType: "cause" | "petition") {
  const modal = (
    <ShareModal url={url} title="T" entityId="p1" entityType={entityType} />
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      {modal}
      {modal}
    </QueryClientProvider>,
  );
}

const open = () =>
  fireEvent.click(screen.getAllByRole("button", { name: "Share" })[0]);

describe("ShareModal short link requests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    auth.mockReturnValue({ user: { id: "u1" } });
    create.mockResolvedValue({
      success: true,
      shortUrl: "https://www.refreeg.com/s/abc",
    });
  });

  it("requests nothing until a dialog opens", () => {
    renderModals("petition");

    expect(create).not.toHaveBeenCalled();
  });

  it("requests the petition short link once on open", async () => {
    renderModals("petition");
    open();

    await waitFor(() =>
      expect(
        screen.getByDisplayValue("https://www.refreeg.com/s/abc"),
      ).toBeTruthy(),
    );
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith("p1", "petition");
  });

  it("never requests one for a cause", () => {
    renderModals("cause");
    open();

    expect(create).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue(`${url}?ref_v1=u1`)).toBeTruthy();
  });

  it("keeps the full link for a signed-out visitor", () => {
    auth.mockReturnValue({ user: null });
    renderModals("petition");
    open();

    expect(create).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue(url)).toBeTruthy();
  });

  it.each([
    [
      "is refused",
      () => create.mockResolvedValue({ success: false, error: "Page gone." }),
      "Page gone.",
    ],
    [
      "fails",
      () => create.mockRejectedValue(new Error("Load failed")),
      "Load failed",
    ],
  ])(
    "shows the error and keeps the full link when the request %s",
    async (_label, arrange, message) => {
      arrange();
      renderModals("petition");
      open();

      await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
      expect(screen.getByRole("alert").textContent).toBe(message);
      expect(screen.getByDisplayValue(url)).toBeTruthy();
      expect(create).toHaveBeenCalledTimes(1);
    },
  );
});

describe("campaign QR code", () => {
  it("opens the donate page and keeps the referral code intact", () => {
    auth.mockReturnValue({ user: { id: "u1" } });
    renderModals("cause");
    open();
    fireEvent.mouseDown(screen.getByRole("tab", { name: /qr code/i }));

    expect(screen.getByText(`${url}/donate?ref_v1=u1`)).toBeTruthy();
  });
});

describe("ShareModal social buttons", () => {
  const record = saveCauseShare as jest.Mock;
  let openWindow: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    auth.mockReturnValue({ user: null });
    openWindow = jest.spyOn(window, "open").mockImplementation(() => null);
  });

  const share = () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Share on WhatsApp" }));
  };

  it("records a cause share, then opens the network", async () => {
    renderModals("cause");
    share();

    await waitFor(() => expect(openWindow).toHaveBeenCalled());
    expect(record).toHaveBeenCalledWith("p1");
    expect(openWindow.mock.calls[0][0]).toContain("https://wa.me/?text=");
  });

  it("opens the network for a petition without a cause record", async () => {
    renderModals("petition");
    share();

    await waitFor(() => expect(openWindow).toHaveBeenCalled());
    expect(record).not.toHaveBeenCalled();
  });

  it("shows why a share could not be recorded", async () => {
    record.mockRejectedValueOnce(new Error("Could not record."));
    renderModals("cause");
    share();

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toBe("Could not record."),
    );
    expect(openWindow).not.toHaveBeenCalled();
  });
});
