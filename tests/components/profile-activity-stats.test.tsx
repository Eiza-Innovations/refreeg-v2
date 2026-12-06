import { render, screen } from "@testing-library/react";
import { ActivityStats } from "@/components/profile/private/activity-stats";

it("shows a failed count as an error instead of a zero or loading skeleton", () => {
  const { container } = render(
    <ActivityStats
      stats={[
        {
          label: "Petitions signed",
          value: "0",
          error: "Signature count unavailable",
        },
      ]}
    />,
  );
  expect(screen.getByText("Signature count unavailable")).toBeInTheDocument();
  expect(screen.queryByText("0")).not.toBeInTheDocument();
  expect(container.querySelector(".animate-pulse")).toBeNull();
});

it("shows a successful zero count", () => {
  render(<ActivityStats stats={[{ label: "Petitions signed", value: "0" }]} />);
  expect(screen.getByText("0")).toBeInTheDocument();
});

it("keeps amount styling when the label changes", () => {
  render(
    <ActivityStats
      stats={[{ label: "Lifetime giving", value: "₦500", isAmount: true }]}
    />,
  );
  expect(screen.getByText("₦500")).toHaveClass("text-forest");
});
