/**
 * Derives the short public display name (`FirstName L.`) from a full name
 * when the user has not set an explicit `display_name`. Never appends state
 * or country so geographic location is never leaked publicly.
 */
export function deriveShortDisplayName(
  fullName: string | null | undefined,
  fallback = "Supporter",
): string {
  const parts = (fullName ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback;
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

export function resolvePublicDisplayName(
  user:
    | {
        displayName?: string | null;
        fullName?: string | null;
        username?: string | null;
      }
    | null
    | undefined,
  fallback = "Supporter",
): string {
  const explicit = user?.displayName?.trim();
  if (explicit) return explicit;

  const derived = deriveShortDisplayName(user?.fullName, "");
  if (derived) return derived;

  const handle = user?.username?.trim();
  if (handle) return handle;

  return fallback;
}
