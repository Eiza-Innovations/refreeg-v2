export function isProfileComplete(
  fullName?: string | null,
  profilePhoto?: string | null,
) {
  return Boolean(fullName?.trim() && profilePhoto);
}
