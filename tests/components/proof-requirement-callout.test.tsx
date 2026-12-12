import { render, screen } from "@testing-library/react";
import { ProofRequirementCallout } from "@/components/proof/proof-requirement-callout";
import type { OpenProofRequirement } from "@/types/proof-types";

jest.mock("@/components/proof/proof-upload-dialog", () => ({
  ProofUploadDialog: ({
    pendingMilestones,
  }: {
    pendingMilestones?: number[];
  }) => (
    <div data-testid="upload-dialog">{(pendingMilestones ?? []).join(",")}</div>
  ),
}));

const causeId = "22222222-2222-2222-2222-222222222222";

function makeReq(
  overrides: Partial<OpenProofRequirement> = {},
): OpenProofRequirement {
  return {
    cause_id: causeId,
    milestone: 25,
    status: "pending",
    deadline: new Date(Date.now() + 3 * 86_400_000),
    cause: { title: "Clean Water", compliance_paused: false },
    needInfo: null,
    ...overrides,
  };
}

describe("ProofRequirementCallout", () => {
  it("keeps suspension wording when paused with a need_info receipt", () => {
    render(
      <ProofRequirementCallout
        causeId={causeId}
        requirements={[
          makeReq({
            status: "submitted",
            cause: { title: "Clean Water", compliance_paused: true },
            needInfo: { reason: "Blurry", message: "Upload clearer receipt." },
          }),
        ]}
      />,
    );

    expect(screen.getByText(/is suspended/i)).toBeInTheDocument();
    expect(
      screen.getByText(/hidden from the platform and not accepting donations/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Upload clearer receipt\./i)).toBeInTheDocument();
  });

  it("shows both the admin note and the pending deadline when both exist", () => {
    render(
      <ProofRequirementCallout
        causeId={causeId}
        requirements={[
          makeReq({
            milestone: 25,
            status: "submitted",
            needInfo: { reason: "Blurry", message: "Include vendor stamp." },
          }),
          makeReq({
            milestone: 50,
            status: "pending",
          }),
        ]}
      />,
    );

    expect(screen.getByText(/More info needed/i)).toBeInTheDocument();
    expect(screen.getByText(/Include vendor stamp\./i)).toBeInTheDocument();
    expect(
      screen.getByText(/Action needed: “Clean Water” crossed 50%/i),
    ).toBeInTheDocument();
    const dialogs = screen.getAllByTestId("upload-dialog");
    expect(dialogs.map((d) => d.textContent)).toEqual(["25", "50"]);
  });

  it("shows More info needed banner when only need_info is open", () => {
    render(
      <ProofRequirementCallout
        causeId={causeId}
        requirements={[
          makeReq({
            milestone: 25,
            status: "submitted",
            needInfo: { reason: "Blurry", message: "Resend invoice." },
          }),
        ]}
      />,
    );

    expect(screen.getByText(/More info needed/i)).toBeInTheDocument();
    expect(screen.getByText(/Resend invoice\./i)).toBeInTheDocument();
    expect(screen.getByTestId("upload-dialog")).toHaveTextContent("25");
  });
});
