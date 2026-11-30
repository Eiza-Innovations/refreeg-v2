import type { Option } from "@/types/options";

/** Wishlist lifecycle states, as shown in analytics tables and filters. */
export const wishlistStatusOptions = [
  { label: "Active", value: "active" },
  { label: "Archived", value: "archived" },
  { label: "Removed", value: "removed" },
] as const satisfies readonly Option[];
