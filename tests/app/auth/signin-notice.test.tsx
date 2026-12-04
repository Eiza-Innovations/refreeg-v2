import { render, screen } from "@testing-library/react";
import SignInPage from "@/app/auth/signin/page";

let query = "";
jest.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(query),
  useRouter: () => ({ push: jest.fn(), prefetch: jest.fn() }),
}));
jest.mock("@/hooks/use-toast", () => ({ toast: jest.fn() }));
jest.mock("@/hooks/use-signin-form", () => ({
  useSigninForm: () => ({
    user: null,
    isLoading: false,
    form: { email: "", password: "" },
    setFormFields: jest.fn(),
    errors: {},
    loadingType: null,
    handleSubmit: jest.fn(),
    handleGoogleSignIn: jest.fn(),
  }),
}));

const ended = "Your session is no longer valid. Please sign in again.";
const generic = "You need to log in first to continue.";

describe("sign-in notice", () => {
  it("explains an ended session", () => {
    query = "redirect=%2Fonboarding&reason=session-ended";
    render(<SignInPage />);
    expect(screen.getByText(ended)).toBeTruthy();
    expect(screen.queryByText(generic)).toBeNull();
  });

  it("keeps the usual notice otherwise", () => {
    query = "redirect=%2Fonboarding";
    render(<SignInPage />);
    expect(screen.getByText(generic)).toBeTruthy();
    expect(screen.queryByText(ended)).toBeNull();
  });
});
