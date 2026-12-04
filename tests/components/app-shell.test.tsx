/**
 * @jest-environment jsdom
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { getUserRoleInfo } from "@/actions/admin/role-actions";
import { getProfile } from "@/actions/users/profile-actions";
import { listBookmarkedIds } from "@/actions/users/saved-actions";
import { AppShell } from "@/components/app-shell/app-shell";
import { setSavedCount } from "@/lib/saved/saved-count";

jest.mock("@/actions/users/profile-actions", () => ({ getProfile: jest.fn() }));
jest.mock("@/actions/users/saved-actions", () => ({
  listBookmarkedIds: jest.fn(),
}));
jest.mock("@/actions/admin/role-actions", () => ({
  getUserRoleInfo: jest.fn(),
}));
jest.mock("@/hooks/use-auth", () => {
  const user = { id: "u1" };
  return { useAuth: () => ({ user, isLoading: false }) };
});
jest.mock("@/components/app-shell/app-shell-nav", () => ({
  AppShellNav: (props: { isAdmin: boolean; savedCount?: number }) => (
    <nav>{`admin:${props.isAdmin} saved:${props.savedCount ?? "none"}`}</nav>
  ),
}));
jest.mock("@/components/app-shell/app-shell-header", () => ({
  AppShellHeader: () => null,
}));
jest.mock("@/components/app-shell/sidebar-cta-card", () => ({
  SidebarCtaCard: () => null,
}));
jest.mock("@/components/layout/Logo", () => ({ Logo: () => null }));

function renderShell() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <AppShell>page content</AppShell>
    </QueryClientProvider>,
  );
  return client;
}

describe("AppShell", () => {
  beforeEach(() => {
    (getProfile as jest.Mock).mockResolvedValue(null);
    (getUserRoleInfo as jest.Mock).mockResolvedValue({ isAdmin: true });
    (listBookmarkedIds as jest.Mock).mockResolvedValue(["a", "b"]);
  });

  it("shows the admin link state and saved count", async () => {
    renderShell();

    await waitFor(() =>
      expect(screen.getByText("admin:true saved:2")).toBeTruthy(),
    );
  });

  it("keeps rendering when every request is dropped", async () => {
    const dropped = new TypeError("Load failed");
    (getProfile as jest.Mock).mockRejectedValue(dropped);
    (getUserRoleInfo as jest.Mock).mockRejectedValue(dropped);
    (listBookmarkedIds as jest.Mock).mockRejectedValue(dropped);
    setSavedCount(null);

    const client = renderShell();

    await waitFor(() =>
      expect(
        ["profile", "userRole", "saved-count"].map(
          (key) => client.getQueryState([key, "u1"])?.status,
        ),
      ).toEqual(["error", "error", "error"]),
    );
    expect(screen.getByText("page content")).toBeTruthy();
    expect(screen.getByText("admin:false saved:none")).toBeTruthy();
  });
});
