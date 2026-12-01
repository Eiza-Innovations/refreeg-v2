/** Returned by announcement actions given an id that is not a valid uuid. */
export const UNKNOWN_ANNOUNCEMENT = {
  success: false,
  error: "Unknown announcement",
} as const;
