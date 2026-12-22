import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { DevicePushSetting } from "@/app/dashboard/settings/components/device-push-setting";
import {
  enablePush,
  getSubscription,
  ownsSubscription,
  preparePushRegistration,
  pushSupport,
} from "@/lib/notifications/push-client";

jest.mock("@/lib/notifications/push-client", () => ({
  disablePush: jest.fn(),
  enablePush: jest.fn(),
  getSubscription: jest.fn(),
  ownsSubscription: jest.fn(),
  preparePushRegistration: jest.fn(),
  pushSupport: jest.fn(),
}));

function renderSetting() {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
          },
        })
      }
    >
      <DevicePushSetting userId="user-1" />
    </QueryClientProvider>,
  );
}

describe("browser notification setting", () => {
  beforeEach(() => {
    Object.defineProperty(window, "Notification", {
      configurable: true,
      value: { permission: "granted" },
    });
    (pushSupport as jest.Mock).mockReturnValue("supported");
    (preparePushRegistration as jest.Mock).mockResolvedValue({
      publicKey: "key",
    });
    (getSubscription as jest.Mock).mockResolvedValue(null);
    (ownsSubscription as jest.Mock).mockReturnValue(false);
  });

  it("updates optimistically, then rolls back if registration fails", async () => {
    let reject!: (error: Error) => void;
    (enablePush as jest.Mock).mockImplementation(
      () =>
        new Promise((_resolve, fail) => {
          reject = fail;
        }),
    );
    renderSetting();
    const toggle = screen.getByRole("switch", { name: "Push on this browser" });
    await waitFor(() => expect(toggle).toBeEnabled());
    fireEvent.click(toggle);
    await waitFor(() => expect(toggle).toHaveAttribute("aria-checked", "true"));
    expect(toggle).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Saving notification setting",
    );
    await act(async () => reject(new Error("Registration failed")));
    await waitFor(() =>
      expect(toggle).toHaveAttribute("aria-checked", "false"),
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Registration failed");
  });

  it("does not mark an unowned browser subscription as enabled", async () => {
    (getSubscription as jest.Mock).mockResolvedValue({ endpoint: "existing" });
    renderSetting();
    const toggle = screen.getByRole("switch", { name: "Push on this browser" });
    await waitFor(() => expect(toggle).toBeEnabled());
    expect(toggle).toHaveAttribute("aria-checked", "false");
  });

  it("shows Home Screen guidance without attempting registration", async () => {
    (pushSupport as jest.Mock).mockReturnValue("install");
    renderSetting();
    expect(
      await screen.findByText(/add RefreeG to your Home Screen/),
    ).toBeVisible();
    expect(
      screen.getByRole("switch", { name: "Push on this browser" }),
    ).toBeDisabled();
    expect(preparePushRegistration).not.toHaveBeenCalled();
  });
});
