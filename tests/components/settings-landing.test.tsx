import { render, screen, within } from "@testing-library/react";
import SettingsPage from "@/app/dashboard/settings/page";
import AccountSettingsPage from "@/app/dashboard/settings/account/page";
import { AccountSection } from "@/app/dashboard/settings/account/account-section";
import { getCachedProfile } from "@/lib/profile-cache";

jest.mock("next/navigation", () => ({
  usePathname: () => "/dashboard/settings",
  redirect: jest.fn(),
}));
jest.mock("@/lib/auth/auth", () => ({
  auth: jest.fn().mockResolvedValue({ user: { id: "user-1" } }),
}));
jest.mock("@/lib/profile-cache", () => ({ getCachedProfile: jest.fn() }));
jest.mock("@/app/dashboard/settings/password-form", () => ({
  PasswordForm: () => <div>Password form</div>,
}));
jest.mock("@/app/dashboard/settings/delete-account-card", () => ({
  DeleteAccountCard: () => <div>Delete account</div>,
}));
jest.mock("@/app/dashboard/settings/account/email-card", () => ({
  EmailCard: ({ email }: { email: string }) => <div>Email {email}</div>,
}));

const mockProfile = getCachedProfile as jest.Mock;

describe("AccountSection", () => {
  it("shows email, password and account closure", () => {
    render(<AccountSection email="ada@example.test" />);
    expect(screen.getByText("Email ada@example.test")).toBeInTheDocument();
    expect(screen.getByText("Password form")).toBeInTheDocument();
    expect(screen.getByText("Delete account")).toBeInTheDocument();
  });

  it("skips the email card when the account has no email", () => {
    render(<AccountSection email={null} />);
    expect(screen.queryByText(/^Email /)).toBeNull();
  });
});

describe("settings landing page", () => {
  it("opens the first section instead of a placeholder", async () => {
    mockProfile.mockResolvedValue({
      email: "ada@example.test",
      account_type: "individual",
      is_verified: true,
    });
    render(await SettingsPage());
    expect(screen.getByText("Password form")).toBeInTheDocument();
    expect(screen.queryByText(/Choose a section/)).toBeNull();
    expect(
      within(screen.getByRole("navigation", { name: "Settings" })).getByRole(
        "link",
        { name: "Security" },
      ),
    ).toHaveAttribute("aria-current", "page");
  });

  it("lists sections for phones in the same order as the menu", async () => {
    mockProfile.mockResolvedValue({
      email: "ada@example.test",
      account_type: "organization",
      is_verified: false,
    });
    render(await SettingsPage());
    const phoneLinks = within(
      screen.getByRole("navigation", { name: "Settings sections" }),
    )
      .getAllByRole("link")
      .map((link) => link.textContent);
    expect(phoneLinks).toEqual(
      [
        "Security",
        "Notifications",
        "Organization",
        "Verification",
        "Close account",
      ].map((title) => expect.stringMatching(new RegExp(`^${title}`))),
    );
  });

  it("explains when settings can't load", async () => {
    mockProfile.mockRejectedValue(new Error("down"));
    render(await SettingsPage());
    expect(
      screen.getByText(/couldn.t load your settings/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole("navigation")).toBeNull();
  });

  it("explains on the Security page too when settings can't load", async () => {
    mockProfile.mockRejectedValue(new Error("down"));
    render(await AccountSettingsPage());
    expect(
      screen.getByText(/couldn.t load your settings/i),
    ).toBeInTheDocument();
    expect(screen.queryByText("Password form")).toBeNull();
  });

  it("has no back link on the landing page", async () => {
    mockProfile.mockResolvedValue({
      email: "ada@example.test",
      account_type: "individual",
      is_verified: true,
    });
    render(await SettingsPage());
    expect(screen.queryByText("All settings")).toBeNull();
  });
});
