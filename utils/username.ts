import { MAX_USERNAME_LENGTH } from "@/lib/schemas/onboarding-profile.schema";

export const RESERVED_USERNAMES = [
  "about-us",
  "admin",
  "ai-agent",
  "api",
  "auth",
  "bounties",
  "campaign",
  "causes",
  "coming-soon",
  "community",
  "crowdfund",
  "dashboard",
  "delete-account",
  "discover",
  "docs",
  "faq",
  "how-it-works",
  "how-to-start-a-cause",
  "onboarding",
  "organization",
  "petitions",
  "receipt",
  "referrals",
  "settings",
  "terms",
  "theme",
  "wallet",
  "wishlist",
] as const;

export function isReservedUsername(username: string): boolean {
  return (RESERVED_USERNAMES as readonly string[]).includes(
    username.trim().toLowerCase(),
  );
}

export function suggestUsername(
  email?: string | null,
  fullName?: string | null,
): string {
  const suffix = Math.floor(100 + Math.random() * 900).toString();
  // Long names must still fit the username rule once the suffix is added.
  const withSuffix = (base: string) =>
    `${base.slice(0, MAX_USERNAME_LENGTH - suffix.length - 1)}_${suffix}`;

  if (fullName && fullName.trim().length >= 2) {
    const parts = fullName
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .map((p) => p.replace(/[^a-z0-9]/g, ""))
      .filter(Boolean);

    if (parts.length >= 2) {
      return withSuffix(`${parts[0]}_${parts[1]}`);
    }
    if (parts.length === 1 && parts[0].length >= 2) {
      return withSuffix(parts[0]);
    }
  }

  if (email) {
    const prefix = email
      .split("@")[0]
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "")
      .slice(0, 20);

    if (prefix.length >= 2) {
      return withSuffix(prefix);
    }
  }

  return withSuffix("user");
}
