import { auth } from "@/lib/auth/auth";
import { redirect } from "next/navigation";
import { ClaimBanner } from "@/components/engagement/ClaimBanner";
import { isSessionInvalidated } from "@/lib/auth/session-guard";
import { getCachedProfile } from "@/lib/profile-cache";
import {
  QueryClient,
  HydrationBoundary,
  dehydrate,
} from "@tanstack/react-query";
import { withQuery } from "@/lib/auth/with-query";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();

  if (!session?.user) {
    redirect("/auth/signin");
  }

  const userId = session.user.id as string;
  const [invalidated, profile] = await Promise.all([
    isSessionInvalidated(userId, (session.user as any).loginTime),
    getCachedProfile(userId).catch(() => null),
  ]);
  if (invalidated) {
    redirect(
      withQuery("/api/auth/force-signout", { redirect: "/auth/signin" }),
    );
  }

  const completedOnboarding = (session.user as any).onboardingCompleted;

  if (!completedOnboarding) {
    redirect("/onboarding");
  }

  const queryClient = new QueryClient();
  if (profile) queryClient.setQueryData(["profile", userId], profile);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      {children}
    </HydrationBoundary>
  );
}
