import { render, screen } from "@testing-library/react";
import { usePathname } from "next/navigation";
import { SettingsNav } from "@/app/dashboard/settings/components/settings-nav";

jest.mock("next/navigation", () => ({ usePathname: jest.fn() }));

const mockPathname = usePathname as jest.Mock;

describe("SettingsNav", () => {
  it("marks the first section as current on the settings landing page", () => {
    mockPathname.mockReturnValue("/dashboard/settings");
    render(<SettingsNav />);
    expect(screen.getByRole("link", { name: "Security" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(
      screen.getByRole("link", { name: "Notifications" }),
    ).not.toHaveAttribute("aria-current");
  });

  it("marks the section that matches the route", () => {
    mockPathname.mockReturnValue("/dashboard/settings/notifications");
    render(<SettingsNav />);
    expect(screen.getByRole("link", { name: "Notifications" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Security" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("shows Organization only to organization accounts", () => {
    mockPathname.mockReturnValue("/dashboard/settings");
    const { rerender } = render(<SettingsNav />);
    expect(screen.queryByRole("link", { name: "Organization" })).toBeNull();
    rerender(<SettingsNav isOrganization />);
    expect(screen.getByRole("link", { name: "Organization" })).toBeVisible();
  });
});
