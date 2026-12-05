import { revalidatePath } from "next/cache";
import { z } from "zod";
import { partnerCategoryOptions } from "@/lib/options/partner-credits.options";

export const uuidSchema = z.string().trim().uuid();

export class PartnerDomainError extends Error {}

export function parseCurrencyInput(raw: string): number {
  const cleaned = raw.replace(/,/g, "").trim();
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100) / 100;
}

export function toNum(value: unknown): number {
  if (value == null) return 0;
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

export function revalidatePartnerViews(causeId?: string) {
  revalidatePath("/dashboard/admin/partners");
  revalidatePath("/dashboard/partner-credits");
  if (causeId) {
    revalidatePath(`/campaigns/${causeId}`);
  }
}

export function categoryTokensFor(categories: readonly string[]): Set<string> {
  const tokens = new Set<string>();
  for (const raw of categories) {
    const lower = raw.trim().toLowerCase();
    if (!lower) continue;
    tokens.add(lower);
    const matched = partnerCategoryOptions.find(
      (opt) => opt.value === lower || opt.label.toLowerCase() === lower,
    );
    if (matched) {
      tokens.add(matched.value);
      tokens.add(matched.label.toLowerCase());
    }
  }
  return tokens;
}
