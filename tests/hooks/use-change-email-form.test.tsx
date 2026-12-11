import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useChangeEmailForm } from "@/hooks/use-change-email-form";
import { requestEmailChangeAction } from "@/actions/users/auth-actions";
import { toast } from "@/hooks/use-toast";

jest.mock("@/actions/users/auth-actions", () => ({
  requestEmailChangeAction: jest.fn(),
}));
jest.mock("@/hooks/use-toast", () => ({ toast: jest.fn() }));

const mockRequest = requestEmailChangeAction as jest.Mock;

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider
    client={
      new QueryClient({ defaultOptions: { mutations: { retry: false } } })
    }
  >
    {children}
  </QueryClientProvider>
);

const setup = () => {
  const onSent = jest.fn();
  const hook = renderHook(
    () => useChangeEmailForm("old@example.test", onSent),
    { wrapper },
  );
  return { ...hook, onSent };
};

const fillAndSubmit = (
  result: { current: ReturnType<typeof useChangeEmailForm> },
  email: string,
  password: string,
) => {
  act(() => result.current.setFormFields("email", email));
  act(() => result.current.setFormFields("password", password));
  act(() =>
    result.current.handleSubmit({
      preventDefault: jest.fn(),
    } as unknown as React.FormEvent),
  );
};

describe("useChangeEmailForm", () => {
  beforeEach(() => jest.clearAllMocks());

  it("blocks an invalid email before calling the action", () => {
    const { result } = setup();

    fillAndSubmit(result, "nope", "secret");

    expect(mockRequest).not.toHaveBeenCalled();
    expect(result.current.errors.email).toBe("Enter a valid email address");
  });

  it("puts a wrong password under the password field", async () => {
    mockRequest.mockResolvedValue({
      success: false,
      error: "That password is not right. 2 attempts left.",
      code: "bad_password",
    });
    const { result, onSent } = setup();

    fillAndSubmit(result, "new@example.test", "wrong");

    await waitFor(() =>
      expect(result.current.passwordError).toBe(
        "That password is not right. 2 attempts left.",
      ),
    );
    expect(result.current.submitError).toBeUndefined();
    expect(result.current.copy.submitLabel).toBe("Try again");
    expect(onSent).not.toHaveBeenCalled();
  });

  it("clears the password error on edit but keeps the failure note", async () => {
    mockRequest.mockResolvedValue({
      success: false,
      error: "That password is not right. 2 attempts left.",
      code: "bad_password",
    });
    const { result } = setup();
    fillAndSubmit(result, "new@example.test", "wrong");
    await waitFor(() => expect(result.current.passwordError).toBeDefined());

    act(() => result.current.setFormFields("password", "wrong2"));

    expect(result.current.passwordError).toBeUndefined();
    expect(result.current.copy.submitLabel).toBe("Try again");
  });

  it("shows other action errors under the form", async () => {
    mockRequest.mockResolvedValue({
      success: false,
      error: "That is already your email address.",
      code: "same",
    });
    const { result } = setup();

    fillAndSubmit(result, "old@example.test", "secret");

    await waitFor(() =>
      expect(result.current.submitError).toBe(
        "That is already your email address.",
      ),
    );
    expect(result.current.copy.bannerDescription).toContain("old@example.test");

    act(() => result.current.setFormFields("email", "other@example.test"));
    expect(result.current.submitError).toBeUndefined();
  });

  it("confirms and closes once the link is sent", async () => {
    mockRequest.mockResolvedValue({ success: true });
    const { result, onSent } = setup();

    fillAndSubmit(result, " new@example.test ", "secret");

    await waitFor(() => expect(onSent).toHaveBeenCalled());
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Confirmation sent" }),
    );
  });
});
