import "server-only";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";

/** Trusts `userId`, so callers must authenticate the person first. */
export async function saveInterests(
  userId: string,
  data: { interests: string[]; location?: string },
): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: {
      interests: data.interests,
      interest_location: data.location || null,
    },
  });

  revalidatePath("/dashboard");
}
