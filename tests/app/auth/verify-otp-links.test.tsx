import { render, screen } from "@testing-library/react";
import VerifyOtpPage from "@/app/auth/verify-otp/page";

let query = "";
jest.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(query),
}));
jest.mock("@/hooks/use-verify-otp", () => ({
  formatCountdown: () => "0:00",
  useVerifyOtp: () => ({
    otpCode: "",
    cooldown: 0,
    restartRequired: false,
    changeCode: jest.fn(),
    submitCode: jest.fn(),
    resendCode: jest.fn(),
  }),
}));
jest.mock("@/components/auth/AuthShell", () => ({
  AuthShell: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("@/components/ui/beat-otp-input", () => ({
  BeatOtpInput: () => null,
}));

const changeEmailHref = () =>
  screen.getByRole("link", { name: "Change email" }).getAttribute("href");

describe("verify-otp change email link", () => {
  it("returns to the organization form with the invitation", () => {
    query = "email=a%40b.co&type=organization&redirect=%2Finvite";
    render(<VerifyOtpPage />);

    expect(changeEmailHref()).toBe(
      "/auth/signup/organization?email=a%40b.co&redirect=%2Finvite",
    );
  });

  it("drops a redirect that leaves the site", () => {
    query = "email=a%40b.co&redirect=%2F%2Fexample.org";
    render(<VerifyOtpPage />);

    expect(changeEmailHref()).toBe("/auth/signup?email=a%40b.co");
  });
});
