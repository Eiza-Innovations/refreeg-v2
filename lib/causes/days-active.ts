const DAY_MS = 1000 * 60 * 60 * 24;

/** Whole days between two dates, or null when either is missing. */
export function daysBetween(
  start?: Date | string | null,
  end?: Date | string | null,
): number | null {
  if (!start || !end) return null;
  const startDate = start instanceof Date ? start : new Date(start);
  const endDate = end instanceof Date ? end : new Date(end);
  if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
    throw new Error("Invalid date format provided");
  }
  return Math.ceil((endDate.getTime() - startDate.getTime()) / DAY_MS);
}
