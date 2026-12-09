/**
 * @jest-environment jsdom
 */
import { render } from "@testing-library/react";
import { SidebarCtaCard } from "@/components/app-shell/sidebar-cta-card";

describe("SidebarCtaCard", () => {
  it("renders nothing while auth or profile is loading", () => {
    const { container } = render(
      <SidebarCtaCard isAuthenticated={false} isVerified={false} isLoading />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders nothing for verified users", () => {
    const { container } = render(<SidebarCtaCard isAuthenticated isVerified />);
    expect(container.firstChild).toBeNull();
  });

  it("prompts unverified users once loaded", () => {
    const { getByText } = render(
      <SidebarCtaCard isAuthenticated isVerified={false} />,
    );
    expect(getByText("Complete KYC")).toBeTruthy();
  });
});
