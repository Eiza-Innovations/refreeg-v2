"use server";

import type { ProfileUpdateResult } from "@/types/profile-types";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth/auth";
import { cryptoGivingTotals } from "@/lib/donations/crypto-donations";
import { isReservedUsername } from "@/utils/username";
import { isOwnUploadKey } from "@/lib/s3/owned-key";
import {
  completeOnboardingCore,
  createOnboardingProfileCore,
  mapPrismaToProfile,
  OnboardingValidationError,
  saveStep1ProgressCore,
  saveStep2ProgressCore,
  updateBankDetailsCore,
  updateProfileCore,
} from "@/lib/users/profile-core";
import type {
  Profile,
  ProfileFormData,
  BankDetailsFormData,
  OnboardingProfileData,
} from "@/types";
import { SESSION_ENDED_MESSAGE } from "@/lib/auth/session-ended";
import type {
  OnboardingProfileResult,
  OnboardingWriteResult,
  Step1Meta,
} from "@/types/onboarding-types";
import { KycStatus, KycVerification } from "@/types/kyc-types";
import {
  kycUserIdSchema,
  userKycStatusSchema,
} from "@/lib/schemas/kyc-review.schema";

async function assertSelf(userId: string): Promise<void> {
  const session = await auth();
  const sessionUserId = session?.user?.id;
  if (!sessionUserId) {
    throw new Error("You need to be signed in.");
  }
  assertOwnProfile(sessionUserId, userId);
}

function assertOwnProfile(sessionUserId: string, userId: string): void {
  if (userId !== sessionUserId) {
    throw new Error("You can only manage your own profile.");
  }
}

export async function getProfile(userId: string): Promise<Profile | null> {
  await assertSelf(userId);
  try {
    const [profile, fundedCauses, crypto] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        omit: { password: true },
      }),

      prisma.donation.findMany({
        where: { userId, status: "completed" },
        select: { causeId: true },
        distinct: ["causeId"],
      }),
      cryptoGivingTotals(userId),
    ]);

    if (!profile) return null;

    const mapped = mapPrismaToProfile(profile);
    mapped.causes_count = new Set([
      ...fundedCauses.map((d) => d.causeId),
      ...crypto.causeIds,
    ]).size;
    return mapped;
  } catch (error) {
    console.error("Error fetching profile:", error);
    throw error;
  }
}

export async function hasBankDetails(userId: string): Promise<boolean> {
  const profile = await getProfile(userId);
  return !!(profile && profile.account_number && profile.bank_name);
}

export async function updateProfile(
  userId: string,
  profileData: ProfileFormData,
): Promise<ProfileUpdateResult> {
  try {
    const session = await auth();
    if (!session?.user?.id)
      return { success: false, error: "You need to be signed in." };
    if (session.user.id !== userId)
      return { success: false, error: "You can only manage your own profile." };
    const profile = await updateProfileCore(userId, profileData);

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/profile");
    revalidatePath("/dashboard/profile/edit");
    if (profile.username) {
      revalidatePath(`/${profile.username}`);
    }
    revalidatePath("/");
    revalidatePath("/dashboard/settings");

    return { success: true, data: profile };
  } catch (error) {
    console.error("Error updating profile:", error);
    if ((error as { code?: string })?.code === "P2002")
      return {
        success: false,
        error: "This username is already taken. Please choose another.",
      };
    if ((error as { code?: string })?.code === "P2025")
      return { success: false, error: SESSION_ENDED_MESSAGE };
    return {
      success: false,
      error:
        error instanceof OnboardingValidationError
          ? error.message
          : "Failed to update profile",
    };
  }
}

export async function setProfilePhoto(s3Key: string): Promise<string> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) throw new Error("You need to be signed in.");
  if (!isOwnUploadKey(s3Key, "profiles", userId)) {
    throw new Error("Invalid photo upload.");
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data: { profilePhoto: s3Key },
    select: { username: true },
  });

  revalidatePath("/dashboard/profile");
  revalidatePath("/dashboard/profile/edit");
  if (updated?.username) {
    revalidatePath(`/${updated.username}`);
  }
  revalidatePath("/");
  return s3Key;
}

export async function updateBankDetails(
  userId: string,
  bankData: BankDetailsFormData,
): Promise<Profile> {
  await assertSelf(userId);
  const profile = await updateBankDetailsCore(userId, bankData);

  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard/settings/bank");
  return profile;
}

export async function clearBankDetails(userId: string): Promise<Profile> {
  await assertSelf(userId);
  try {
    const data = await prisma.user.update({
      where: { id: userId },
      data: {
        accountNumber: null,
        bankName: null,
        accountName: null,
        subAccountCode: null,
        flutterwaveSubAccountId: null,
      },
    });

    revalidatePath("/dashboard/settings");
    revalidatePath("/dashboard/settings/bank");
    return mapPrismaToProfile(data);
  } catch (error) {
    console.error("Error clearing bank details:", error);
    throw error;
  }
}

/** Runs an onboarding save, returning failures the person needs to see. */
async function runOnboardingWrite<T>(
  userId: string,
  write: () => Promise<T>,
): Promise<OnboardingWriteResult<T>> {
  // A deleted account has no session, and a thrown message would be hidden.
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: SESSION_ENDED_MESSAGE, sessionEnded: true };
  }
  assertOwnProfile(session.user.id, userId);
  try {
    return { success: true, data: await write() };
  } catch (error) {
    // Thrown messages are hidden in production, so hand these back instead.
    if (error instanceof OnboardingValidationError) {
      return {
        success: false,
        error: error.message,
        ...(error.statusCode === 401 && { sessionEnded: true }),
      };
    }
    throw error;
  }
}

export async function createOnboardingProfile(
  userId: string,
  profileData: OnboardingProfileData,
  oauthAvatarUrl?: string | null,
): Promise<OnboardingWriteResult<OnboardingProfileResult>> {
  return runOnboardingWrite(userId, async () => {
    const data = await createOnboardingProfileCore(
      userId,
      profileData,
      oauthAvatarUrl,
    );

    revalidatePath("/dashboard");
    revalidatePath("/");
    return data;
  });
}

async function hasCompletedOnboardingOrThrow(userId: string): Promise<boolean> {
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

async function getCurrentOnboardingStepOrThrow(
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

async function getOnboardingDataOrThrow(userId: string): Promise<{
  accountType: string;
  organizationPurpose: string;
  gender: string;
  profile: {
    firstName: string;
    lastName: string;
    displayName: string;
    username: string;
    bio: string;
    location: string;
    phone: string;
    email: string;
    profilePhoto?: string;
  };
}> {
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

export async function getOnboardingData(userId: string): Promise<{
  accountType: string;
  organizationPurpose: string;
  gender: string;
  profile: {
    firstName: string;
    lastName: string;
    displayName: string;
    username: string;
    bio: string;
    location: string;
    phone: string;
    email: string;
    profilePhoto?: string;
  };
}> {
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

export async function saveStep1Progress(
  userId: string,
  accountType: string,
  meta?: Step1Meta,
): Promise<OnboardingWriteResult> {
  return runOnboardingWrite(userId, async () => {
    await saveStep1ProgressCore(userId, accountType, meta);
    revalidatePath("/onboarding");
  });
}

export async function saveStep2Progress(
  userId: string,
  gender: string,
): Promise<OnboardingWriteResult> {
  return runOnboardingWrite(userId, async () => {
    await saveStep2ProgressCore(userId, gender);
    revalidatePath("/onboarding");
  });
}

export async function checkUsernameAvailability(
  username: string,
  currentUserId?: string,
): Promise<boolean> {
  try {
    const normalizedUsername = username.trim().toLowerCase();
    if (!normalizedUsername || normalizedUsername.length < 3) {
      return true;
    }

    if (isReservedUsername(normalizedUsername)) return false;

    const profile = await prisma.user.findUnique({
      where: { username: normalizedUsername },
      select: { id: true },
    });

    if (!profile) return true;

    if (currentUserId && profile.id === currentUserId) return true;

    return false;
  } catch (error) {
    console.error("Error checking username availability:", error);
    return false;
  }
}

/**
 * Fetch the organization onboarding data for the owner to pre-fill Step 3B.
 */
export async function getOrganizationOnboardingData(userId: string) {
  try {
    const org = await prisma.organization.findFirst({
      where: { ownerId: userId },
      select: {
        id: true,
        name: true,
        organisationType: true,
        registrationNumber: true,
        country: true,
        purpose: true,
        contactRole: true,
        verificationStatus: true,
        phone: true,
        address: true,
        industry: true,
        logoUrl: true,
        bio: true,
        websiteUrl: true,
        instagramUrl: true,
        twitterUrl: true,
        tiktokUrl: true,
        facebookUrl: true,
        whatsappNumber: true,
        preferences: true,
        csrBudget: true,
        csrFinancialYearStart: true,
        csrFocusCauses: true,
      },
    });

    if (!org) return null;

    return {
      id: org.id,
      name: org.name,
      organisationType: org.organisationType || "",
      registrationNumber: org.registrationNumber || "",
      country: org.country || "",
      purpose: org.purpose || "",
      contactRole: org.contactRole || "",
      verificationStatus: org.verificationStatus,
      phone: org.phone || "",
      address: org.address || "",
      industry: org.industry || "",
      logoUrl: org.logoUrl || "",
      bio: org.bio || "",
      websiteUrl: org.websiteUrl || "",
      instagramUrl: org.instagramUrl || "",
      twitterUrl: org.twitterUrl || "",
      tiktokUrl: org.tiktokUrl || "",
      facebookUrl: org.facebookUrl || "",
      whatsappNumber: org.whatsappNumber || "",
      preferences: (org.preferences || {}) as Record<string, boolean>,
      csrBudget: org.csrBudget == null ? null : Number(org.csrBudget),
      csrFinancialYearStart: org.csrFinancialYearStart || "",
      csrFocusCauses: org.csrFocusCauses ?? [],
    };
  } catch (error) {
    console.error("Error fetching organization onboarding data:", error);
    return null;
  }
}

export async function completeOnboarding(userId: string): Promise<void> {
  await assertSelf(userId);
  await completeOnboardingCore(userId);

  revalidatePath("/onboarding");
  revalidatePath("/dashboard");
}

export async function isProfileComplete(
  userId: string,
): Promise<{ isComplete: boolean; missingFields: string[] }> {
  try {
    const profile = await prisma.user.findUnique({
      where: { id: userId },
      select: { fullName: true, profilePhoto: true },
    });

    if (!profile) {
      return { isComplete: false, missingFields: ["profile"] };
    }

    const missingFields: string[] = [];

    if (!profile.fullName || profile.fullName.trim() === "") {
      missingFields.push("full name");
    }

    if (!profile.profilePhoto) {
      missingFields.push("profile picture");
    }

    return {
      isComplete: missingFields.length === 0,
      missingFields,
    };
  } catch (error) {
    console.error("Error in isProfileComplete:", error);
    return { isComplete: false, missingFields: ["profile"] };
  }
}

export async function hasKycVerification(
  userId: string,
): Promise<KycVerification | null> {
  try {
    const parsedId = kycUserIdSchema.safeParse({ userId });
    if (!parsedId.success) return null;

    const data = await prisma.kyc_verifications.findFirst({
      where: { user_id: parsedId.data.userId },
    });

    if (!data) return null;

    if (
      data.document_url &&
      !data.document_url.startsWith("http") &&
      !data.document_url.startsWith("/api/s3/image")
    ) {
      (data as any).document_url =
        `/api/s3/image?key=${encodeURIComponent(data.document_url)}`;
    }

    return data as unknown as KycVerification;
  } catch (error) {
    console.error("Error in hasKycVerification:", error);
    return null;
  }
}

export async function updateKycStatus(
  verificationId: string,
  status: KycStatus,
  notes?: string,
) {
  try {
    const parsed = userKycStatusSchema.safeParse({
      verificationId,
      status,
      notes,
    });
    if (!parsed.success) {
      throw new Error(
        parsed.error.issues[0]?.message ?? "Invalid KYC status update",
      );
    }

    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) throw new Error("Not authenticated");

    const verification = await prisma.kyc_verifications.findUnique({
      where: { id: parsed.data.verificationId },
      select: { user_id: true },
    });
    if (!verification || verification.user_id !== userId) {
      throw new Error("No verification record found for this id.");
    }

    const data = await prisma.kyc_verifications.update({
      where: { id: parsed.data.verificationId },
      data: {
        status: parsed.data.status,
        verification_notes: parsed.data.notes ?? null,
        updated_at: new Date(),
      },
    });

    return data;
  } catch (error) {
    console.error("Error in updateKycStatus:", error);
    throw error;
  }
}

export async function getProfileByUsername(
  username: string,
): Promise<Profile | null> {
  try {
    const profile = await prisma.user.findUnique({
      where: { username },
    });

    if (!profile) return null;

    return mapPrismaToProfile(profile);
  } catch (error) {
    console.error("Error in getProfileByUsername:", error);
    return null;
  }
}

/**
 * Where the onboarding wizard should start, for one signed-in person.
 *
 * Unlike the three helpers it is built from, this does not hide a database
 * failure behind a default ("step 1", "not finished", "no data"): a dropped
 * connection must not send someone who is half way through back to the start,
 * where they could pick a different account type.
 */
export async function getOnboardingProgress(userId: string) {
  await assertSelf(userId);
  if (await hasCompletedOnboardingOrThrow(userId)) {
    return { completed: true as const };
  }
  const [step, data] = await Promise.all([
    getCurrentOnboardingStepOrThrow(userId),
    getOnboardingDataOrThrow(userId),
  ]);
  return { completed: false as const, step, data };
}
