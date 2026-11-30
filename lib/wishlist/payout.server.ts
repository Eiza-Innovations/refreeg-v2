import "server-only";
import { revalidatePath } from "next/cache";
import { wishlistSharePath } from "@/lib/wishlist/payout";

export function revalidateSharePath(
  username: string | null | undefined,
  slug: string,
) {
  const path = wishlistSharePath(username, slug);
  if (path) revalidatePath(path);
}
