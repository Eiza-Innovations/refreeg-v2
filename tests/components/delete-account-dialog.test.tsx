import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { signOut } from "next-auth/react";
import { DeleteAccountDialog } from "@/app/dashboard/settings/delete-account-dialog";
import { deleteUserAccount } from "@/actions/users/user-actions";

jest.mock("@/actions/users/user-actions", () => ({
  deleteUserAccount: jest.fn(),
}));
jest.mock("next-auth/react", () => ({ signOut: jest.fn() }));
jest.mock("@/hooks/use-toast", () => ({ toast: jest.fn() }));

const mockDelete = deleteUserAccount as jest.Mock;

const renderDialog = () => {
  const onOpenChange = jest.fn();
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { mutations: { retry: false } } })
      }
    >
      <DeleteAccountDialog
        email="ada@example.test"
        open
        onOpenChange={onOpenChange}
      />
    </QueryClientProvider>,
  );
  return onOpenChange;
};

describe("DeleteAccountDialog", () => {
  beforeEach(() => jest.clearAllMocks());

  it("names the account it will delete", () => {
    renderDialog();
    expect(screen.getByText("ada@example.test")).toBeInTheDocument();
  });

  it("keeps the dialog open and shows the action's error", async () => {
    mockDelete.mockResolvedValue({
      error: "Pause your active campaigns first.",
    });
    const onOpenChange = renderDialog();

    fireEvent.click(
      screen.getByRole("button", { name: "Yes, delete my account" }),
    );

    expect(
      await screen.findByText("Pause your active campaigns first."),
    ).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
  });

  it("signs out after the account is deleted", async () => {
    mockDelete.mockResolvedValue({ error: null });
    renderDialog();

    fireEvent.click(
      screen.getByRole("button", { name: "Yes, delete my account" }),
    );

    await waitFor(() =>
      expect(signOut).toHaveBeenCalledWith({ redirect: false }),
    );
  });
});
