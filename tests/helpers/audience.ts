import type { AudienceSpec } from "@/types/email-audience-types";

/** An audience spec for tests, defaulting to everyone with no narrowing. */
export const spec = (over: Partial<AudienceSpec> = {}): AudienceSpec => ({
  base: "all_users",
  includeEmails: [],
  filters: {},
  excludeGroups: [],
  excludeEmails: [],
  ...over,
});
