import "server-only";
import { prisma } from "@/lib/prisma";
import type { OnboardingSnapshot } from "@/types/onboarding-types";

// These trust `userId`, so callers must authenticate the person first.

export async function hasCompletedOnboardingOrThrow(
  userId: string,
): Promise<boolean> {
  const profile = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      fullName: true,
      phone: true,
      email: true,
      firstName: true,
      lastName: true,
      username: true,
      location: true,
      createdAt: true,
      onboarding_completed: true,
    },
  });

  if (!profile) {
    return false;
  }

  if (profile.onboarding_completed === true) {
    return true;
  }

  return new Date(profile.createdAt) < new Date("2024-12-21");
}

export async function hasCompletedOnboarding(userId: string): Promise<boolean> {
  try {
    return await hasCompletedOnboardingOrThrow(userId);
  } catch (error) {
    console.error("Error checking onboarding completion:", error);
    return false;
  }
}

export async function getCurrentOnboardingStepOrThrow(
  userId: string,
): Promise<number> {
  const profile = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      accountType: true,
      gender: true,
      firstName: true,
      lastName: true,
      username: true,
      location: true,
      phone: true,
      email: true,
      profilePhoto: true,
    },
  });

  if (!profile) {
    return 1;
  }

  if (!profile.accountType) {
    return 1;
  }

  if (profile.accountType === "organization") {
    const org = await prisma.organization.findFirst({
      where: { ownerId: userId },
      select: { purpose: true, csrBudget: true },
    });
    if (!org) return 3.5;

    if (org.purpose !== "fundraising" && org.csrBudget == null) {
      return 3.6;
    }
    return 3.7;
  }

  if (!profile.gender) {
    return 2;
  }

  const hasProfileData = !!(
    profile.firstName &&
    profile.lastName &&
    profile.username &&
    profile.location &&
    profile.phone &&
    profile.email
  );

  if (!hasProfileData) {
    return 3;
  }

  return 4;
}

export async function getCurrentOnboardingStep(
  userId: string,
): Promise<number> {
  try {
    return await getCurrentOnboardingStepOrThrow(userId);
  } catch (error) {
    console.error("Error determining onboarding step:", error);
    return 1;
  }
}

export async function getOnboardingDataOrThrow(
  userId: string,
): Promise<OnboardingSnapshot> {
  const profile = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      accountType: true,
      gender: true,
      firstName: true,
      lastName: true,
      organizationPurpose: true,
      displayName: true,
      username: true,
      bio: true,
      location: true,
      phone: true,
      email: true,
      profilePhoto: true,
    },
  });

  if (!profile) {
    return {
      accountType: "",
      organizationPurpose: "",
      gender: "",
      profile: {
        firstName: "",
        lastName: "",
        displayName: "",
        username: "",
        bio: "",
        location: "",
        phone: "",
        email: "",
      },
    };
  }

  return {
    accountType: profile.accountType || "",
    organizationPurpose: profile.organizationPurpose || "",
    gender: profile.gender || "",
    profile: {
      firstName: profile.firstName || "",
      lastName: profile.lastName || "",
      displayName: profile.displayName || "",
      username: profile.username || "",
      bio: profile.bio || "",
      location: profile.location || "",
      phone: profile.phone || "",
      email: profile.email || "",
      profilePhoto: profile.profilePhoto || undefined,
    },
  };
}

export async function getOnboardingData(
  userId: string,
): Promise<OnboardingSnapshot> {
  try {
    return await getOnboardingDataOrThrow(userId);
  } catch (error) {
    console.error("Error fetching onboarding data:", error);
    return {
      accountType: "",
      organizationPurpose: "",
      gender: "",
      profile: {
        firstName: "",
        lastName: "",
        displayName: "",
        username: "",
        bio: "",
        location: "",
        phone: "",
        email: "",
      },
    };
  }
}
