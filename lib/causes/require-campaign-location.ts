/** Trims a new campaign's location and enforces the required and max length rules. */
export function requireCampaignLocation(input?: string | null): string {
  const location = input?.trim();
  if (!location) throw new Error("Campaign location is required");
  if (location.length > 100) {
    throw new Error("Campaign location must be less than 100 characters");
  }
  return location;
}
