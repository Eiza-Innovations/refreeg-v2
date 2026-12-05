import { getOrganizationGate } from "@/lib/organizations/verification-gate";

/** Organisation owners are verified by company approval, not the identity flag. */
export async function getWishlistOwnerVerification(
  userId: string,
  owner: { accountType: string | null; isVerified: boolean | null },
) {
  if (owner.accountType !== "organization") {
    return { isVerified: Boolean(owner.isVerified), block: null };
  }
  const { block } = await getOrganizationGate(userId, "create");
  return { isVerified: !block, block };
}
