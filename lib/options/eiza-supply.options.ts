import type { Option } from "@/types/options";

export const eizaMintPoolOptions = [
  { label: "Treasury · rewards pool", value: "rewards_pool" },
] as const satisfies readonly Option[];

export const eizaBurnPoolOptions = [
  { label: "Treasury · unissued rewards", value: "unissued_rewards" },
] as const satisfies readonly Option[];
