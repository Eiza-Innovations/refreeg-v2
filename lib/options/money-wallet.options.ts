import type { Option } from "@/types/options";

export const movementFilterOptions = [
  { label: "All", value: "all" },
  { label: "Money in", value: "in" },
  { label: "Money out", value: "out" },
] as const satisfies readonly Option[];
