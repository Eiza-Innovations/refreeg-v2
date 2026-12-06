import { fireEvent, render, screen } from "@testing-library/react";
import { DropOffBody } from "@/app/dashboard/admin/campaign-analytics/drop-off/DropOffBody";

it("shows the real error and lets the person retry", () => {
  const onRetry = jest.fn();
  render(
    <DropOffBody
      report={null}
      error="Funnel data unavailable"
      compare={false}
      onRetry={onRetry}
    />,
  );
  expect(screen.getByText("Funnel data unavailable")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(onRetry).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

it("shows a loading state while the report is pending", () => {
  render(
    <DropOffBody
      report={null}
      error={null}
      compare={false}
      onRetry={jest.fn()}
    />,
  );
  expect(
    screen.getByRole("status", { name: "Loading drop-off points" }),
  ).toBeInTheDocument();
});

it("shows the empty state when there are no tracked views", () => {
  render(
    <DropOffBody
      report={{ steps: [], reasons: [], segments: [] }}
      error={null}
      compare={false}
      onRetry={jest.fn()}
    />,
  );
  expect(
    screen.getByText("No giving activity tracked for this period"),
  ).toBeInTheDocument();
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});
