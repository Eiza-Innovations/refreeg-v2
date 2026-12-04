import { act, renderHook, waitFor } from "@testing-library/react";
import { signOut } from "next-auth/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  completeOnboarding,
  createOnboardingProfile,
  getOnboardingProgress,
  saveStep1Progress,
  saveStep2Progress,
} from "@/actions/users/profile-actions";
import { useOnboarding } from "@/hooks/use-onboarding";
import { hardNavigate } from "@/lib/hard-navigate";

const push = jest.fn();
const update = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams("redirect=%2Fdashboard%2Fcauses"),
}));
const mockSession: { current: object } = {
  current: {
    status: "authenticated",
    update,
    data: {
      user: {
        id: "u1",
        name: "Ada Obi",
        email: "ada@example.com",
        image: null,
      },
    },
  },
};
jest.mock("next-auth/react", () => ({
  signOut: jest.fn(),
  useSession: () => mockSession.current,
}));
jest.mock("@/hooks/use-toast", () => ({ toast: jest.fn() }));
jest.mock("@/lib/hard-navigate", () => ({ hardNavigate: jest.fn() }));
jest.mock("@/actions/users/profile-actions", () => ({
  getOnboardingProgress: jest.fn().mockResolvedValue({
    completed: false,
    step: 2,
    data: {
      accountType: "individual",
      organizationPurpose: "",
      gender: "",
      profile: {
        firstName: "",
        lastName: "",
        username: "",
        bio: "",
        location: "",
        phone: "",
      },
    },
  }),
  saveStep1Progress: jest.fn().mockResolvedValue({ success: true }),
  saveStep2Progress: jest.fn().mockResolvedValue({ success: true }),
  createOnboardingProfile: jest
    .fn()
    .mockResolvedValue({ success: true, data: {} }),
  completeOnboarding: jest.fn().mockResolvedValue(undefined),
}));

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider
    client={
      new QueryClient({ defaultOptions: { mutations: { retry: false } } })
    }
  >
    {children}
  </QueryClientProvider>
);

describe("useOnboarding", () => {
  const signedIn = {
    status: "authenticated",
    update,
    data: {
      user: {
        id: "u1",
        name: "Ada Obi",
        email: "ada@example.com",
        image: null,
      },
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    mockSession.current = signedIn;
  });

  it("sends signed-out visitors to sign in", async () => {
    mockSession.current = { status: "unauthenticated", update, data: null };
    renderHook(() => useOnboarding(), { wrapper });

    await waitFor(() => expect(push).toHaveBeenCalledWith("/auth/signin"));
  });

  it("sends people who already finished onboarding to the dashboard", async () => {
    (getOnboardingProgress as jest.Mock).mockResolvedValueOnce({
      completed: true,
    });
    renderHook(() => useOnboarding(), { wrapper });

    await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard"));
  });

  it("does not fall back to step 1 when progress cannot be loaded, and can retry", async () => {
    localStorage.setItem("onboarding_step1_confirmed", "1");
    (getOnboardingProgress as jest.Mock).mockRejectedValueOnce(
      new Error("Server has closed the connection"),
    );
    const { result } = renderHook(() => useOnboarding(), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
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
      ),
    });

    await waitFor(() =>
      expect(result.current.loadError).toBe("Server has closed the connection"),
    );
    expect(result.current.isLoading).toBe(false);
    expect(result.current.user).toBeNull();
    expect(result.current.currentStepId).toBe("account-type");

    await act(async () => {
      await result.current.retryLoad();
    });

    await waitFor(() => expect(result.current.currentStepId).toBe("gender"));
    expect(result.current.loadError).toBeNull();
  });

  it("opens a newly registered individual on step 1 with their sign-up choice preselected", async () => {
    const { result } = renderHook(() => useOnboarding(), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.currentStepId).toBe("account-type");
    expect(result.current.onboardingData.accountType).toBe("individual");
  });

  it("remembers that step 1 was confirmed, so a refresh resumes on gender", async () => {
    const { result } = renderHook(() => useOnboarding(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      result.current.handleStep1Next("individual");
    });
    await waitFor(() => expect(result.current.currentStepId).toBe("gender"));
    expect(localStorage.getItem("onboarding_step1_confirmed")).toBe("1");

    const refreshed = renderHook(() => useOnboarding(), { wrapper });
    await waitFor(() => expect(refreshed.result.current.isLoading).toBe(false));
    expect(refreshed.result.current.currentStepId).toBe("gender");
  });

  it("resumes on the saved step and splits the name for the profile", async () => {
    localStorage.setItem("onboarding_step1_confirmed", "1");
    const { result } = renderHook(() => useOnboarding(), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.currentStepId).toBe("gender");
    expect(result.current.onboardingData.profile.firstName).toBe("Ada");
    expect(result.current.onboardingData.profile.lastName).toBe("Obi");
  });

  it("saves the gender, then moves to the profile step", async () => {
    const { result } = renderHook(() => useOnboarding(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() => {
      result.current.handleStep2Next("female");
    });

    await waitFor(() => expect(result.current.currentStepId).toBe("profile"));
    expect(saveStep2Progress).toHaveBeenCalledWith("u1", "female");
    expect(result.current.onboardingData.gender).toBe("female");
  });

  it("saves the profile with its S3 photo key, syncs state, and moves to kyc", async () => {
    const s3Key = "uploads/profiles/u1/u1/images/avatar.jpg";
    (createOnboardingProfile as jest.Mock).mockResolvedValueOnce({
      success: true,
      data: { profilePhoto: s3Key },
    });
    const { result } = renderHook(() => useOnboarding(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() => {
      result.current.handleProfileSubmit({
        firstName: "Ada",
        lastName: "Obi",
        username: "ada_obi",
        location: "Nigeria",
        phone: "+2348034128890",
        email: "ada@example.com",
        profilePhoto: s3Key,
      });
    });

    await waitFor(() => expect(result.current.currentStepId).toBe("kyc"));
    expect(createOnboardingProfile).toHaveBeenCalledWith(
      "u1",
      expect.objectContaining({
        username: "ada_obi",
        profilePhoto: s3Key,
      }),
      null,
    );
    expect(result.current.onboardingData.profile.profilePhoto).toBe(s3Key);
    expect(result.current.onboardingData.profile.username).toBe("ada_obi");
  });

  it("stays on the step and exposes a validation error", async () => {
    (createOnboardingProfile as jest.Mock).mockResolvedValueOnce({
      success: false,
      error: "This username is already taken. Please choose another.",
    });
    const { result } = renderHook(() => useOnboarding(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    const stepBefore = result.current.currentStepId;

    act(() => {
      result.current.handleProfileSubmit({
        firstName: "Ada",
        lastName: "Obi",
        username: "ada_obi",
        location: "Nigeria",
        phone: "+2348034128890",
        email: "ada@example.com",
        profilePhoto: null,
      });
    });

    await waitFor(() =>
      expect(result.current.profileError).toBe(
        "This username is already taken. Please choose another.",
      ),
    );
    expect(result.current.currentStepId).toBe(stepBefore);
  });

  it("clears the error and moves on when the retry succeeds", async () => {
    (createOnboardingProfile as jest.Mock).mockResolvedValueOnce({
      success: false,
      error: "Username must be 30 characters or fewer",
    });
    const { result } = renderHook(() => useOnboarding(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    const submission = {
      firstName: "Ada",
      lastName: "Obi",
      username: "ada_obi",
      location: "Nigeria",
      phone: "+2348034128890",
      email: "ada@example.com",
      profilePhoto: null,
    };

    act(() => {
      result.current.handleProfileSubmit(submission);
    });
    await waitFor(() => expect(result.current.profileError).toBeDefined());

    act(() => {
      result.current.handleProfileSubmit(submission);
    });

    await waitFor(() => expect(result.current.currentStepId).toBe("kyc"));
    expect(result.current.profileError).toBeUndefined();
  });

  it("drops the save error once the profile is edited", async () => {
    (createOnboardingProfile as jest.Mock).mockResolvedValueOnce({
      success: false,
      error: "This username is already taken. Please choose another.",
    });
    const { result } = renderHook(() => useOnboarding(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() => {
      result.current.handleProfileSubmit({
        firstName: "Ada",
        lastName: "Obi",
        username: "ada_obi",
        location: "Nigeria",
        phone: "+2348034128890",
        email: "ada@example.com",
        profilePhoto: null,
      });
    });
    await waitFor(() => expect(result.current.profileError).toBeDefined());

    act(() => {
      result.current.updateOnboardingData("profile", {
        ...result.current.onboardingData.profile,
        username: "ada_obi_2",
      });
    });

    await waitFor(() => expect(result.current.profileError).toBeUndefined());
  });

  it("signs out when the save says the session ended", async () => {
    (createOnboardingProfile as jest.Mock).mockResolvedValueOnce({
      success: false,
      error: "Your session is no longer valid. Please sign in again.",
      sessionEnded: true,
    });
    const { result } = renderHook(() => useOnboarding(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() => {
      result.current.handleProfileSubmit({
        firstName: "Ada",
        lastName: "Obi",
        username: "ada_obi",
        location: "Nigeria",
        phone: "+2348034128890",
        email: "ada@example.com",
        profilePhoto: null,
      });
    });

    await waitFor(() =>
      expect(signOut).toHaveBeenCalledWith({
        redirectTo: "/auth/signin?redirect=%2Fonboarding&reason=session-ended",
      }),
    );
  });

  it.each([
    [
      "account type",
      saveStep1Progress,
      (state: ReturnType<typeof useOnboarding>) =>
        state.handleStep1Next("individual"),
    ],
    [
      "gender",
      saveStep2Progress,
      (state: ReturnType<typeof useOnboarding>) =>
        state.handleStep2Next("female"),
    ],
  ])(
    "signs out when the %s step says the session ended",
    async (_label, action, submit) => {
      (action as jest.Mock).mockResolvedValueOnce({
        success: false,
        error: "Your session is no longer valid. Please sign in again.",
        sessionEnded: true,
      });
      const { result } = renderHook(() => useOnboarding(), { wrapper });
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      const stepBefore = result.current.currentStepId;

      act(() => {
        submit(result.current);
      });

      await waitFor(() =>
        expect(signOut).toHaveBeenCalledWith({
          redirectTo:
            "/auth/signin?redirect=%2Fonboarding&reason=session-ended",
        }),
      );
      expect(result.current.currentStepId).toBe(stepBefore);
    },
  );

  it("shows a step save failure on the step without signing out", async () => {
    (saveStep2Progress as jest.Mock).mockResolvedValueOnce({
      success: false,
      error: "Could not save your gender.",
    });
    const { result } = renderHook(() => useOnboarding(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    const stepBefore = result.current.currentStepId;

    act(() => {
      result.current.handleStep2Next("female");
    });

    await waitFor(() =>
      expect(result.current.genderError).toBe("Could not save your gender."),
    );
    expect(result.current.currentStepId).toBe(stepBefore);
    expect(signOut).not.toHaveBeenCalled();
  });

  it("completes onboarding and goes to the requested redirect", async () => {
    const { result } = renderHook(() => useOnboarding(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() => {
      result.current.handleComplete();
    });

    await waitFor(() =>
      expect(hardNavigate).toHaveBeenCalledWith("/dashboard/causes"),
    );
    expect(completeOnboarding).toHaveBeenCalledWith("u1");
    expect(update).toHaveBeenCalledWith({ onboardingCompleted: true });
  });
});
