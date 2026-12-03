import { render, screen } from "@testing-library/react";
import Step3 from "@/app/onboarding/step3";

jest.mock("@/components/causes/LocationSelector", () => ({
  LocationSelector: () => null,
}));
jest.mock("@/hooks/use-profile-step-form", () => ({
  useProfileStepForm: () => ({
    form: {
      firstName: "Ada",
      lastName: "Obi",
      username: "ada_obi",
      location: "Nigeria",
      phone: "",
      consent: true,
    },
    setFormFields: jest.fn(),
    errors: {},
    usernameStatus: "idle",
    photoUrl: null,
    isUploadingPhoto: false,
    pickPhoto: jest.fn(),
    submit: jest.fn(),
  }),
}));

const props = {
  user: { id: "u1", email: "ada@example.com" },
  onboardingData: {},
  onNext: jest.fn(),
  updateOnboardingData: jest.fn(),
  isSubmitting: false,
} as unknown as React.ComponentProps<typeof Step3>;

const message = "This username is already taken. Please choose another.";

describe("Step3 server error", () => {
  it("shows the message returned by the save", () => {
    render(<Step3 {...props} submitError={message} />);
    expect(screen.getByText(message)).toBeTruthy();
  });

  it("shows nothing when the save has not failed", () => {
    render(<Step3 {...props} />);
    expect(screen.queryByText(message)).toBeNull();
  });
});
