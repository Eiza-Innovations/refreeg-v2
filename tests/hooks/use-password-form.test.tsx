import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { usePasswordForm } from "@/hooks/use-password-form";
import {
  getHasPasswordAction,
  updatePasswordAction,
} from "@/actions/users/auth-actions";
import { toast } from "@/hooks/use-toast";

jest.mock("@/actions/users/auth-actions", () => ({
  getHasPasswordAction: jest.fn(),
  updatePasswordAction: jest.fn(),
}));
jest.mock("@/hooks/use-toast", () => ({ toast: jest.fn() }));

const mockHasPassword = getHasPasswordAction as jest.Mock;
const mockUpdate = updatePasswordAction as jest.Mock;

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider
    client={
      new QueryClient({
        defaultOptions: {
          queries: { retry: false },
          mutations: { retry: false },
        },
      })
    }
  >
    {children}
  </QueryClientProvider>
);

const submit = (result: { current: ReturnType<typeof usePasswordForm> }) =>
  act(() =>
    result.current.handleSubmit({
      preventDefault: jest.fn(),
    } as unknown as React.FormEvent),
  );

const fill = (
  result: { current: ReturnType<typeof usePasswordForm> },
  fields: Record<"currentPassword" | "newPassword" | "confirmPassword", string>,
) => {
  for (const [key, value] of Object.entries(fields)) {
    act(() => result.current.setFormFields(key as keyof typeof fields, value));
  }
};

const renderLoaded = async (hasPassword: boolean) => {
  mockHasPassword.mockResolvedValue(hasPassword);
  const hook = renderHook(() => usePasswordForm(), { wrapper });
  await waitFor(() =>
    expect(hook.result.current.hasPassword).toBe(hasPassword),
  );
  return hook;
};

describe("usePasswordForm", () => {
  beforeEach(() => jest.clearAllMocks());

  it("reports a failed password check", async () => {
    mockHasPassword.mockRejectedValue(
      new Error("Couldn't check your password."),
    );
    const { result } = renderHook(() => usePasswordForm(), { wrapper });

    await waitFor(() =>
      expect(result.current.loadError).toBe("Couldn't check your password."),
    );
    expect(result.current.hasPassword).toBeUndefined();
  });

  it("asks for every empty field instead of calling the action", async () => {
    const { result } = await renderLoaded(true);

    submit(result);

    expect(mockUpdate).not.toHaveBeenCalled();
    expect(result.current.errors).toEqual({
      currentPassword: "Enter your current password",
      newPassword: "Enter a new password",
      confirmPassword: "Confirm your new password",
    });
  });

  it("doesn't ask for a current password when the account has none", async () => {
    mockUpdate.mockResolvedValue({ success: true });
    const { result } = await renderLoaded(false);
    fill(result, {
      currentPassword: "",
      newPassword: "new-pass-1",
      confirmPassword: "new-pass-1",
    });

    submit(result);

    expect(result.current.errors.currentPassword).toBeUndefined();
    await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
  });

  it("blocks a submit when the passwords don't match", async () => {
    const { result } = await renderLoaded(true);
    fill(result, {
      currentPassword: "old-pass",
      newPassword: "new-pass-1",
      confirmPassword: "new-pass-2",
    });

    submit(result);

    expect(mockUpdate).not.toHaveBeenCalled();
    expect(result.current.errors.confirmPassword).toBe("Passwords don't match");
  });

  it("shows the action's error and clears it on the next edit", async () => {
    mockUpdate.mockResolvedValue({
      success: false,
      error: "Current password is incorrect.",
    });
    const { result } = await renderLoaded(true);
    fill(result, {
      currentPassword: "wrong",
      newPassword: "new-pass-1",
      confirmPassword: "new-pass-1",
    });

    submit(result);

    await waitFor(() =>
      expect(result.current.submitError).toBe("Current password is incorrect."),
    );
    expect(mockUpdate).toHaveBeenCalledWith("wrong", "new-pass-1");
    expect(toast).not.toHaveBeenCalled();

    act(() => result.current.setFormFields("currentPassword", "right"));
    expect(result.current.submitError).toBeUndefined();
  });

  it("sets a first password without a current one, then switches to update", async () => {
    mockUpdate.mockResolvedValue({ success: true });
    const { result } = await renderLoaded(false);
    fill(result, {
      currentPassword: "",
      newPassword: "new-pass-1",
      confirmPassword: "new-pass-1",
    });

    submit(result);

    await waitFor(() => expect(result.current.hasPassword).toBe(true));
    expect(mockUpdate).toHaveBeenCalledWith(null, "new-pass-1");
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Password set" }),
    );
    expect(result.current.form.newPassword).toBe("");
  });
});
