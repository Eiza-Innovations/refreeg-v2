import { z } from "zod";
import {
  userJoinedFilterOptions,
  userKycFilterOptions,
  userRoleFilterOptions,
  userStatusFilterOptions,
} from "@/lib/options/admin-user.options";

const values = <T extends readonly { value: string }[]>(options: T) =>
  options.map((option) => option.value) as [
    T[number]["value"],
    ...T[number]["value"][],
  ];

/** Admin users table filters from the URL; anything unknown falls back to "all". */
export const adminUserFiltersSchema = z.object({
  status: z.enum(values(userStatusFilterOptions)).catch("all"),
  role: z.enum(values(userRoleFilterOptions)).catch("all"),
  joined: z.enum(values(userJoinedFilterOptions)).catch("all"),
  kyc: z.enum(values(userKycFilterOptions)).catch("all"),
});

export type AdminUserFilters = z.infer<typeof adminUserFiltersSchema>;
