import { deriveShortDisplayName } from "@/lib/users/display-name";
import type { Profile, ProfileFormData } from "@/types";

export function buildProfileFormData(
  profile: Profile,
  overrides: Partial<ProfileFormData> = {},
): ProfileFormData {
  return {
    name: profile.full_name ?? "",
    email: profile.email ?? "",
    phone: profile.phone ?? "",
    bio: profile.bio ?? "",
    username: profile.username || undefined,
    display_name:
      profile.display_name ||
      deriveShortDisplayName(profile.full_name, "") ||
      undefined,
    location: profile.location ?? undefined,
    donation_preference:
      (profile.donation_preference as ProfileFormData["donation_preference"]) ??
      "named",
    interests: profile.interests ?? [],
    ...(profile.account_type
      ? {
          account_type: profile.account_type as NonNullable<
            ProfileFormData["account_type"]
          >,
        }
      : {}),
    ...overrides,
  };
}
