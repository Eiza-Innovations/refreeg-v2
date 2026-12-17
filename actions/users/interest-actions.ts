"use server";

import { auth } from "@/lib/auth/auth";
import {
  countCausesByCategory,
  listCauses,
} from "@/actions/causes/cause-list-actions";
import { saveInterests } from "@/lib/users/save-interests";
import { interestOptions } from "@/lib/causes/interest-categories";
import type { Cause } from "@/types/cause-types";
import type { InterestOptionWithCount } from "@/types/interest-types";

export async function getInterestOptions(): Promise<InterestOptionWithCount[]> {
  const countsByCategory = await countCausesByCategory();

  return interestOptions.map((option) => ({
    id: option.id,
    label: option.label,
    count: option.campaignCategoryId
      ? (countsByCategory[option.campaignCategoryId] ?? 0)
      : null,
  }));
}

function categoryIdsForInterests(interests: string[]): string[] {
  return [
    ...new Set(
      interestOptions
        .filter((o) => interests.includes(o.id) && o.campaignCategoryId)
        .map((o) => o.campaignCategoryId!),
    ),
  ];
}

export async function getMatchedCauses(
  interests: string[],
  limit = 6,
): Promise<Cause[]> {
  const categoryIds = categoryIdsForInterests(interests);

  if (categoryIds.length === 0) return [];

  return listCauses({ categories: categoryIds, limit });
}

export async function getMatchedCausesCount(
  interests: string[],
): Promise<number> {
  const categoryIds = categoryIdsForInterests(interests);

  if (categoryIds.length === 0) return 0;

  const countsByCategory = await countCausesByCategory();
  return categoryIds.reduce((sum, id) => sum + (countsByCategory[id] ?? 0), 0);
}

export async function saveUserInterests(data: {
  interests: string[];
  location?: string;
}): Promise<void> {
  const session = await auth();
  if (!session?.user?.id) throw new Error("You need to be signed in.");
  await saveInterests(session.user.id, data);
}
