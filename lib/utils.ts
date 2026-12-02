import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** First letters of the first two words, for avatar fallbacks. */
export function getInitials(name: string, fallback = "?") {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase())
      .join("") || fallback
  );
}

export function formatCurrency(
  amount: number,
  currency = "NGN",
  options?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
    ...options,
  }).format(amount);
}

export function getBaseURL(): string {
  const configured = process.env.NEXT_PUBLIC_BASE_URL;
  if (!configured) return "http://localhost:3000";

  return /^https?:\/\//i.test(configured)
    ? configured
    : `https://${configured}`;
}
