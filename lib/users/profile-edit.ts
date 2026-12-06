import type { Profile, ProfileFormData } from "@/types";
import type { ProfileUpdateFields } from "@/lib/schemas/profile-update.schema";
import { deriveShortDisplayName } from "@/lib/users/display-name";
export function initialFields(profile: Profile): ProfileUpdateFields {
  return {
    full_name: profile.full_name ?? "",
    display_name:
      profile.display_name || deriveShortDisplayName(profile.full_name, ""),
    username: profile.username ?? "",
    phone: profile.phone ?? "",
    location: profile.location ?? "",
    gender: profile.gender ?? "",
    bio: profile.bio ?? "",
  };
}

export function toProfileOverrides(
  initial: ProfileUpdateFields,
  current: ProfileUpdateFields,
): Partial<ProfileFormData> {
  const overrides: Partial<ProfileFormData> = {};
  if (current.full_name !== initial.full_name) {
    overrides.name = current.full_name;
  }
  if (current.display_name !== initial.display_name) {
    overrides.display_name = current.display_name;
  }
  if (current.username !== initial.username && current.username !== "") {
    overrides.username = current.username;
  }
  if (current.phone !== initial.phone) {
    overrides.phone = current.phone;
  }
  if (current.location !== initial.location) {
    overrides.location = current.location;
  }
  if (current.gender !== initial.gender) {
    overrides.gender = current.gender;
  }
  if (current.bio !== initial.bio) {
    overrides.bio = current.bio;
  }
  return overrides;
}
