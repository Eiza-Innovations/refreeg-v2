import { render, screen } from "@testing-library/react";
import { KycStatusBadge } from "@/components/admin/kyc/kyc-status-badge";

describe("KycStatusBadge", () => {
  it.each([
    ["pending", "Needs review"],
    ["in_progress", "In progress"],
    ["resubmitted", "Resubmission requested"],
    ["approved", "Approved"],
    ["rejected", "Rejected"],
  ])("renders %s", (status, label) => {
    render(<KycStatusBadge status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it.each(["legacy_status", "", null, undefined, "__proto__", "constructor"])(
    "keeps unrecognized status %s reviewable without crashing",
    (status) => {
      render(<KycStatusBadge status={status} />);
      expect(screen.getByText("Needs review")).toBeInTheDocument();
    },
  );
});
