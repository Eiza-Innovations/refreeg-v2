jest.mock("@/actions/admin/admin-user-actions", () => ({
  exportUsersToCSV: jest.fn(),
}));
jest.mock("@/actions/users/kyc-actions", () => ({
  sendKycReminderToUnverifiedUsers: jest.fn(),
}));
jest.mock("@/hooks/use-toast", () => ({ toast: jest.fn() }));

import React from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { exportUsersToCSV } from "@/actions/admin/admin-user-actions";
import { sendKycReminderToUnverifiedUsers } from "@/actions/users/kyc-actions";
import { toast } from "@/hooks/use-toast";
import {
  useExportUsersCsv,
  useSendKycReminders,
} from "@/hooks/use-admin-user-tools";

const mockExport = exportUsersToCSV as jest.Mock;
const mockReminders = sendKycReminderToUnverifiedUsers as jest.Mock;
const mockToast = toast as jest.Mock;

const createWrapper = () => {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client }, children);
  Wrapper.displayName = "QueryWrapper";
  return Wrapper;
};

describe("useExportUsersCsv", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    URL.createObjectURL = jest.fn(() => "blob:users");
    URL.revokeObjectURL = jest.fn();
    jest
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
  });

  it("downloads the CSV on success", async () => {
    mockExport.mockResolvedValue({ csv: "ID\n1", error: null });
    const { result } = renderHook(() => useExportUsersCsv(), {
      wrapper: createWrapper(),
    });

    act(() => result.current.mutate());

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalled();
    expect(mockToast).toHaveBeenCalledWith({
      title: "Active users exported to CSV",
    });
  });

  it("shows the action's error and downloads nothing", async () => {
    mockExport.mockResolvedValue({
      csv: "",
      error: "Couldn't export users. Try again.",
    });
    const { result } = renderHook(() => useExportUsersCsv(), {
      wrapper: createWrapper(),
    });

    act(() => result.current.mutate());

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(HTMLAnchorElement.prototype.click).not.toHaveBeenCalled();
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({
        description: "Couldn't export users. Try again.",
        variant: "destructive",
      }),
    );
  });
});

describe("useSendKycReminders", () => {
  beforeEach(() => jest.clearAllMocks());

  it("reports sent, skipped and failed counts", async () => {
    mockReminders.mockResolvedValue({
      sent: 3,
      skipped: 2,
      failed: 1,
      error: null,
    });
    const { result } = renderHook(() => useSendKycReminders(), {
      wrapper: createWrapper(),
    });

    act(() => result.current.mutate());

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockToast).toHaveBeenCalledWith({
      title: "KYC reminders sent",
      description: "Sent 3 reminders, 2 skipped (already in KYC), 1 failed.",
    });
  });

  it("shows the action's error", async () => {
    mockReminders.mockResolvedValue({
      sent: 0,
      skipped: 0,
      failed: 0,
      error: "Couldn't send KYC reminders. Try again.",
    });
    const { result } = renderHook(() => useSendKycReminders(), {
      wrapper: createWrapper(),
    });

    act(() => result.current.mutate());

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({
        description: "Couldn't send KYC reminders. Try again.",
        variant: "destructive",
      }),
    );
  });
});
