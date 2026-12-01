import { render, screen } from "@testing-library/react";
import { usePathname } from "next/navigation";
import { AdminShellNav } from "@/components/admin-shell/AdminShellNav";

jest.mock("next/navigation", () => ({ usePathname: jest.fn() }));
jest.mock("@/hooks/use-admin-shell", () => ({
  useAdminShellSummary: () => ({ counts: undefined }),
}));

const mockPathname = usePathname as jest.Mock;

describe("AdminShellNav", () => {
  it("links to the Email page so admins can reach it from the sidebar", () => {
    mockPathname.mockReturnValue("/dashboard/admin");
    render(<AdminShellNav />);
    expect(screen.getByRole("link", { name: "Email" })).toHaveAttribute(
      "href",
      "/dashboard/admin/notifications",
    );
  });

  it("marks Email as the current page on that route only", () => {
    mockPathname.mockReturnValue("/dashboard/admin/notifications");
    render(<AdminShellNav />);
    expect(screen.getByRole("link", { name: "Email" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Users" })).not.toHaveAttribute(
      "aria-current",
    );
  });
});
