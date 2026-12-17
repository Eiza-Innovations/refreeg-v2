import { genderOptions } from "@/lib/options/profile.options";
import { cryptoGivingTotals } from "@/lib/donations/crypto-donations";
import { MAX_BIO_LENGTH } from "@/lib/schemas/profile-update.schema";
import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isOwnUploadKey } from "@/lib/s3/owned-key";
import { OrganizationBlockedError } from "@/lib/organizations/blocked-error";
import { getOrganizationGate } from "@/lib/organizations/verification-gate";
import { extractS3Key } from "@/lib/s3/s3-utils";
import { validateUpload } from "@/lib/s3/upload-policy";
import {
  fetchBreetBanks,
  resolveBreetBankId,
  validateBreetBankAccount,
} from "@/lib/payments/breet";
import type {
  Profile,
  ProfileFormData,
  BankDetailsFormData,
  OnboardingProfileData,
} from "@/types";
import type {
  OnboardingProfileResult,
  Step1Meta,
} from "@/types/onboarding-types";
import { SESSION_ENDED_MESSAGE } from "@/lib/auth/session-ended";
import {
  MAX_NAME_LENGTH,
  usernameSchema,
} from "@/lib/schemas/onboarding-profile.schema";

export class BankValidationError extends Error {}

const ALLOWED_ONBOARDING_ACCOUNT_TYPES = new Set([
  "individual",
  "creator",
  "non-profit",
  "organization",
  "community",
  "developer",
]);

export const ONBOARDING_USER_SELECT = {
  id: true,
  email: true,
  fullName: true,
  firstName: true,
  lastName: true,
  displayName: true,
  username: true,
  bio: true,
  phone: true,
  location: true,
  profilePhoto: true,
  accountType: true,
  gender: true,
  onboarding_completed: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

export class OnboardingValidationError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "OnboardingValidationError";
    this.statusCode = statusCode;
  }
}

/** Prisma P2025 here means the session outlived its account. */
function throwIfAccountMissing(error: unknown): void {
  if ((error as { code?: string })?.code === "P2025") {
    throw new OnboardingValidationError(SESSION_ENDED_MESSAGE, 401);
  }
}

export function isAllowedOAuthAvatarUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    if (
      parsed.protocol !== "https:" ||
      parsed.username ||
      parsed.password ||
      parsed.port
    ) {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    return (
      /^lh[3-6]\.googleusercontent\.com$/.test(host) ||
      host === "graph.facebook.com" ||
      host === "avatars.githubusercontent.com"
    );
  } catch {
    return false;
  }
}

export function resolveAllowedAvatarRef(
  value: string,
  userId: string,
): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  if (isOwnUploadKey(trimmed, "profiles", userId)) {
    return trimmed;
  }

  const s3Key = extractS3Key(trimmed);
  if (s3Key && isOwnUploadKey(s3Key, "profiles", userId)) {
    return s3Key;
  }

  if (isAllowedOAuthAvatarUrl(trimmed)) {
    return trimmed;
  }

  return null;
}

export function mapPrismaToProfile(p: any): Profile {
  return {
    id: p.id,
    email: p.email,
    full_name: p.fullName,
    first_name: p.firstName,
    last_name: p.lastName,
    username: p.username,
    display_name: p.displayName ?? null,
    phone: p.phone,
    location: p.location,
    donation_preference: p.donationPreference ?? "named",
    account_number: p.accountNumber,
    bank_name: p.bankName,
    account_name: p.accountName,
    sub_account_code: p.subAccountCode,
    flutterwave_sub_account_id: p.flutterwaveSubAccountId || null,
    payout_country: p.payoutCountry || null,
    profile_photo: p.profilePhoto,
    is_blocked: p.isBlocked ?? false,
    referral_code: p.referralCode || null,
    created_at: p.createdAt.toISOString(),
    updated_at: p.updatedAt?.toISOString() || new Date().toISOString(),
    account_type: p.accountType as any,
    is_verified: p.isVerified ?? false,
    total_points: p.total_points ?? 0,
    interests: p.interests ?? [],
    gender: p.gender,
    bio: p.bio,
    twitter_url: p.twitter_url,
    facebook_url: p.facebook_url,
    instagram_url: p.instagram_url,
    linkedin_url: p.linkedin_url,
    crypto_wallets: p.crypto_wallets ?? null,
  } as Profile;
}

export async function updateProfileCore(
  userId: string,
  profileData: ProfileFormData,
): Promise<Profile> {
  try {
    if (profileData.account_type === "organization") {
      const existing = await prisma.user.findUnique({
        where: { id: userId },
        select: { accountType: true },
      });
      if (existing?.accountType === "individual") {
        throw new OnboardingValidationError(
          "Individual accounts cannot be converted to organization accounts.",
        );
      }
    }

    const updateData: Record<string, unknown> = {};
    if (profileData.name !== undefined) updateData.fullName = profileData.name;
    if (profileData.username !== undefined) {
      updateData.username = profileData.username;
    }
    if (profileData.phone !== undefined) {
      updateData.phone = profileData.phone || null;
    }
    if (profileData.bio !== undefined) updateData.bio = profileData.bio;
    if (profileData.location !== undefined) {
      updateData.location = profileData.location || null;
    }
    if (profileData.display_name !== undefined) {
      updateData.displayName = profileData.display_name || null;
    }
    if (profileData.gender !== undefined) {
      const gender = profileData.gender;
      if (gender && !genderOptions.some((option) => option.value === gender)) {
        throw new OnboardingValidationError("Invalid gender value", 400);
      }
      updateData.gender = gender || null;
    }
    if (profileData.donation_preference !== undefined) {
      updateData.donationPreference =
        profileData.donation_preference || "named";
    }
    if (profileData.interests !== undefined) {
      updateData.interests = profileData.interests;
    }
    if (profileData.account_type !== undefined) {
      updateData.accountType = profileData.account_type;
    }
    if (profileData.profile_photo !== undefined) {
      if (!profileData.profile_photo) {
        updateData.profilePhoto = null;
      } else {
        const normalizedPhoto = resolveAllowedAvatarRef(
          profileData.profile_photo,
          userId,
        );
        if (!normalizedPhoto) {
          throw new OnboardingValidationError(
            "Invalid profile photo upload key",
            400,
          );
        }
        updateData.profilePhoto = normalizedPhoto;
      }
    }
    if (profileData.twitter_url !== undefined) {
      updateData.twitter_url = profileData.twitter_url || null;
    }
    if (profileData.facebook_url !== undefined) {
      updateData.facebook_url = profileData.facebook_url || null;
    }
    if (profileData.instagram_url !== undefined) {
      updateData.instagram_url = profileData.instagram_url || null;
    }
    if (profileData.linkedin_url !== undefined) {
      updateData.linkedin_url = profileData.linkedin_url || null;
    }

    const data = await prisma.user.update({
      where: { id: userId },
      data: updateData,
    });

    return mapPrismaToProfile(data);
  } catch (error) {
    console.error("Error updating profile:", error);
    throw error;
  }
}

export async function updateBankDetailsCore(
  userId: string,
  bankData: BankDetailsFormData,
): Promise<Profile> {
  const organization = await getOrganizationGate(userId, "payout");
  if (organization.block) {
    throw new OrganizationBlockedError(organization.block.message);
  }

  if (
    process.env.BREET_APP_ID &&
    process.env.BREET_APP_SECRET &&
    bankData.accountNumber &&
    bankData.bankName
  ) {
    const banks = await fetchBreetBanks().catch(() => []);
    const breetBankId = resolveBreetBankId(bankData.bankName, banks);
    if (breetBankId) {
      const validation = await validateBreetBankAccount(
        breetBankId,
        bankData.accountNumber,
      );
      if (validation.status === "invalid") {
        throw new BankValidationError(
          "We could not verify this bank account with our settlement provider. Please double-check the bank and account number.",
        );
      }
    }
  }

  try {
    // Leaving a foreign account must not keep paying its subaccount.
    const dropForeignAccount = prisma.user.updateMany({
      where: { id: userId, payoutCountry: { not: null } },
      data: { payoutCountry: null, flutterwaveSubAccountId: null },
    });

    const saveAccount = prisma.user.update({
      where: { id: userId },
      data: {
        accountNumber: bankData.accountNumber,
        bankName: bankData.bankName,
        accountName: bankData.accountName,
        ...(bankData.sub_account_code !== undefined
          ? { subAccountCode: bankData.sub_account_code || null }
          : {}),
        ...(bankData.flutterwave_sub_account_id
          ? { flutterwaveSubAccountId: bankData.flutterwave_sub_account_id }
          : {}),
      },
    });

    const [, data] = await prisma.$transaction([
      dropForeignAccount,
      saveAccount,
    ]);

    return mapPrismaToProfile(data);
  } catch (error) {
    console.error("Error updating bank details:", error);
    throw error;
  }
}

export async function createOnboardingProfileCore(
  userId: string,
  profileData: OnboardingProfileData,
  oauthAvatarUrl?: string | null,
): Promise<OnboardingProfileResult> {
  const existingProfile = await prisma.user.findUnique({
    where: { id: userId },
    select: { profilePhoto: true, accountType: true },
  });

  let profilePhotoUrl: string | null = existingProfile?.profilePhoto ?? null;

  if (typeof profileData.profilePhoto === "string") {
    const trimmedKey = profileData.profilePhoto.trim();
    if (trimmedKey) {
      if (!isOwnUploadKey(trimmedKey, "profiles", userId)) {
        throw new OnboardingValidationError(
          "Invalid profile photo upload key",
          400,
        );
      }
      profilePhotoUrl = trimmedKey;
    }
  } else if (profileData.profilePhoto) {
    if (typeof profileData.profilePhoto.arrayBuffer !== "function") {
      throw new OnboardingValidationError("Invalid profile photo file", 400);
    }
    const uploadError = validateUpload({
      entityType: "profiles",
      mediaType: "images",
      contentType: profileData.profilePhoto.type,
      size: profileData.profilePhoto.size,
    });
    if (uploadError) {
      throw new OnboardingValidationError(uploadError, 400);
    }

    const ext = profileData.profilePhoto.name.split(".").pop() || "jpg";
    const uniqueId = randomUUID();
    try {
      const { uploadToS3, generateS3Key } = await import("@/lib/s3/s3-utils");
      const s3Key = generateS3Key({
        entityType: "profiles",
        userId,
        entityId: userId,
        mediaType: "images",
        filename: `${uniqueId}.${ext}`,
      });
      const buffer = Buffer.from(await profileData.profilePhoto.arrayBuffer());
      await uploadToS3(buffer, s3Key, profileData.profilePhoto.type);
      profilePhotoUrl = s3Key;
    } catch (uploadError) {
      console.error("Error uploading profile photo:", uploadError);
      throw new Error("Failed to upload profile photo");
    }
  }

  if (
    !profilePhotoUrl &&
    typeof oauthAvatarUrl === "string" &&
    oauthAvatarUrl.trim()
  ) {
    const resolvedAvatar = resolveAllowedAvatarRef(oauthAvatarUrl, userId);
    if (!resolvedAvatar) {
      throw new OnboardingValidationError("Invalid OAuth avatar URL", 400);
    }
    profilePhotoUrl = resolvedAvatar;
  }

  if (
    (profileData.firstName?.trim().length ?? 0) > MAX_NAME_LENGTH ||
    (profileData.lastName?.trim().length ?? 0) > MAX_NAME_LENGTH
  ) {
    throw new OnboardingValidationError(
      `Names must be ${MAX_NAME_LENGTH} characters or fewer`,
      400,
    );
  }

  const fullName = `${profileData.firstName ?? ""} ${
    profileData.lastName ?? ""
  }`.trim();

  const updateData: Prisma.UserUpdateInput = {
    onboarding_completed: false,
  };

  if (profileData.phone) updateData.phone = profileData.phone;
  if (fullName) updateData.fullName = fullName;
  if (profilePhotoUrl) updateData.profilePhoto = profilePhotoUrl;

  if (profileData.firstName) updateData.firstName = profileData.firstName;
  if (profileData.lastName) updateData.lastName = profileData.lastName;

  if (typeof profileData.username === "string" && profileData.username.trim()) {
    const username = usernameSchema.safeParse(profileData.username);
    if (!username.success) {
      throw new OnboardingValidationError(
        username.error.issues[0].message,
        400,
      );
    }
    updateData.username = username.data.toLowerCase();
  }

  if (profileData.location) updateData.location = profileData.location;

  const trimmedBio =
    typeof profileData.bio === "string" ? profileData.bio.trim() : "";
  if (trimmedBio) updateData.bio = trimmedBio.slice(0, MAX_BIO_LENGTH);

  const trimmedDisplayName =
    typeof profileData.displayName === "string"
      ? profileData.displayName.trim()
      : "";
  if (trimmedDisplayName) {
    updateData.displayName = trimmedDisplayName.slice(0, 100);
  }

  if (existingProfile?.accountType === "organization") {
    updateData.accountType = "organization";
  } else if (existingProfile?.accountType === "individual") {
    updateData.accountType = "individual";
  } else if (profileData.accountType) {
    if (!ALLOWED_ONBOARDING_ACCOUNT_TYPES.has(profileData.accountType)) {
      throw new OnboardingValidationError("Invalid accountType", 400);
    }
    updateData.accountType = profileData.accountType;
  }

  if (profileData.gender) updateData.gender = profileData.gender;

  try {
    return await prisma.user.update({
      where: { id: userId },
      data: updateData,
      select: ONBOARDING_USER_SELECT,
    });
  } catch (error) {
    if (error instanceof OnboardingValidationError) {
      throw error;
    }
    if ((error as { code?: string })?.code === "P2002") {
      throw new OnboardingValidationError(
        "This username is already taken. Please choose another.",
        409,
      );
    }
    console.error("Error creating/updating profile:", error);
    throwIfAccountMissing(error);
    throw new Error("Failed to create profile");
  }
}

export async function saveStep1ProgressCore(
  userId: string,
  accountType: string,
  meta?: Step1Meta,
): Promise<void> {
  try {
    await prisma.user.update({
      where: { id: userId },
      data: {
        accountType,
        ...(meta?.organizationPurpose !== undefined && {
          organizationPurpose: meta.organizationPurpose,
        }),
      },
      select: { id: true },
    });
  } catch (error) {
    console.error("Error in saveStep1ProgressCore:", error);
    throwIfAccountMissing(error);
    throw error;
  }
}

export async function saveStep2ProgressCore(
  userId: string,
  gender: string,
): Promise<void> {
  try {
    await prisma.user.update({
      where: { id: userId },
      data: {
        gender: gender,
      },
      select: { id: true },
    });
  } catch (error) {
    console.error("Error in saveStep2Progress:", error);
    throwIfAccountMissing(error);
    throw error;
  }
}

export async function completeOnboardingCore(userId: string): Promise<void> {
  const profile = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      accountType: true,
      firstName: true,
      lastName: true,
      username: true,
      location: true,
      phone: true,
    },
  });

  if (!profile) {
    throw new Error("Profile not found");
  }

  const missingFields = [
    !profile.accountType && "account type",
    !profile.firstName && "first name",
    !profile.lastName && "last name",
    !profile.username && "username",
    !profile.location && "location",
    !profile.phone && "phone number",
  ].filter(Boolean);

  if (missingFields.length > 0) {
    throw new Error(`Complete ${missingFields.join(", ")} before continuing`);
  }

  await prisma.user.update({
    where: { id: userId },
    data: { onboarding_completed: true },
    select: { id: true },
  });
}

/**
 * Loads a user's full profile plus `causes_count` without reading NextAuth
 * cookies, so both cookie-authenticated Server Actions and Bearer-authenticated
 * mobile routes can share one implementation.
 */
export async function getProfileCore(userId: string): Promise<Profile | null> {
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
}

/** Shared bank-details check for cookie-auth actions and Bearer-auth mobile routes. */
export async function hasBankDetailsCore(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { accountNumber: true, bankName: true },
  });
  return Boolean(user?.accountNumber && user?.bankName);
}

/** Shared profile-completeness check for cookie-auth actions and Bearer-auth mobile routes. */
export async function isProfileCompleteCore(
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
    console.error("Error in isProfileCompleteCore:", error);
    return { isComplete: false, missingFields: ["profile"] };
  }
}
