export const BREET_BASE_URL =
  process.env.BREET_BASE_URL || "https://api.breet.io/v1";

export const BREET_CATALOG_TTL_MS = 60 * 60 * 1000;

export function getBreetEnv(): string {
  return (
    process.env.BREET_ENV || process.env.NEXT_PUBLIC_BREET_ENV || "production"
  );
}

export function isBreetConfigured(): boolean {
  return Boolean(process.env.BREET_APP_ID && process.env.BREET_APP_SECRET);
}

export function getBreetHeaders(): Record<string, string> | null {
  const appId = process.env.BREET_APP_ID;
  const appSecret = process.env.BREET_APP_SECRET;

  if (!appId || !appSecret) return null;

  return {
    "x-app-id": appId,
    "x-app-secret": appSecret,
    "X-Breet-Env": getBreetEnv(),
    "Content-Type": "application/json",
  };
}
