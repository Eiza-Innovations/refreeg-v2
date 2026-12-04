"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { after } from "next/server";
import { checkRateLimit } from "@/lib/api/rate-limit";
import { sendPetitionSignedEmail } from "@/lib/petitions/signed-email";
import { auth } from "@/lib/auth/auth";
import { createSignature } from "@/lib/petitions/create-signature";
import { petitionSignSchema } from "@/lib/schemas/petition-sign.schema";
import type { SignPetitionInput } from "@/types/petition-types";

export async function signPetitionQuick({
  petitionId,
  ...fields
}: SignPetitionInput) {
  const session = await auth();
  const userId = session?.user?.id ?? null;

  const { limited } = checkRateLimit(
    { headers: await headers() },
    { namespace: "petition-sign", limit: 15, windowMs: 60_000 },
  );
  if (limited) {
    return {
      data: null,
      error: "Too many requests. Please try again shortly.",
    };
  }

  const parsed = petitionSignSchema.safeParse(fields);
  if (!parsed.success) {
    return { data: null, error: parsed.error.issues[0].message };
  }

  try {
    const signature = await createSignature(petitionId, userId, {
      amount: 1,
      ...parsed.data,
    });
    revalidatePath("/causes");
    after(() =>
      sendPetitionSignedEmail(petitionId, parsed.data).catch((error) =>
        console.error("Failed to send confirmation email:", error),
      ),
    );
    return { data: signature, error: null };
  } catch (error) {
    return {
      data: null,
      error:
        error instanceof Error
          ? error.message
          : "Could not sign this petition.",
    };
  }
}
