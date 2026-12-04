import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { isUuid } from "@/lib/uuid";
import { checkUserSignature } from "@/lib/petitions/signature-queries";
import { SignatureRejectedError } from "@/lib/petitions/signature-rejected-error";
import type { Signature, SignatureFormData } from "@/types";

const ALREADY_SIGNED = "You have already signed this petition";

export function normalizeSignerEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Whether this email is on the petition, ignoring case and stray spaces. */
export async function hasSignedWithEmail(
  petitionId: string,
  email: string,
): Promise<boolean> {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT id FROM signatures
    WHERE petition_id = ${petitionId}::uuid
      AND lower(btrim(email)) = ${normalizeSignerEmail(email)}
    LIMIT 1`;
  return rows.length > 0;
}

/**
 * Records a signature. Not a server action: callers must pass the `userId`
 * they authenticated themselves.
 */
export async function createSignature(
  petitionId: string,
  userId: string | null,
  signatureData: SignatureFormData,
): Promise<Signature> {
  const petition = isUuid(petitionId)
    ? await prisma.petitions.findUnique({
        where: { id: petitionId },
        select: { status: true, deleted_at: true },
      })
    : null;
  if (!petition || petition.deleted_at || petition.status !== "approved") {
    throw new SignatureRejectedError(
      "This petition is not accepting signatures currently",
      403,
    );
  }

  const signedByUser = userId && (await checkUserSignature(petitionId, userId));
  if (
    signedByUser ||
    (await hasSignedWithEmail(petitionId, signatureData.email))
  ) {
    throw new SignatureRejectedError(ALREADY_SIGNED, 409);
  }

  try {
    const result = await prisma.signatures.create({
      data: {
        petition_id: petitionId,
        ...(userId ? { user_id: userId } : {}),
        amount: signatureData.amount || 1,
        name: signatureData.isAnonymous ? "Anonymous" : signatureData.name,
        email: normalizeSignerEmail(signatureData.email),
        message: signatureData.message || null,
        is_anonymous: signatureData.isAnonymous,
        status: "completed",
      },
    });

    revalidatePath(`/petitions/${petitionId}`);
    revalidatePath("/petitions");
    revalidatePath("/");
    if (userId) {
      revalidatePath("/dashboard/signatures");
    }

    await checkAndSendPetitionGoalReachedEmail(petitionId);

    return {
      ...result,
      amount: Number(result.amount),
      created_at: result.created_at.toISOString(),
    } as unknown as Signature;
  } catch (error) {
    // The unique index catches two requests arriving at the same time.
    if ((error as { code?: string })?.code === "P2002") {
      throw new SignatureRejectedError(ALREADY_SIGNED, 409);
    }
    console.error("Error creating signature:", error);
    throw new Error("Unable to process signature. Please try again.");
  }
}

/**
 * Check if a petition has reached its goal and send notification if so
 * @param petitionId - The ID of the petition to check
 */
async function checkAndSendPetitionGoalReachedEmail(petitionId: string) {
  const petition = await prisma.petitions.findUnique({
    where: { id: petitionId },
    select: { id: true, goal: true, user_id: true, title: true },
  });

  if (!petition) {
    console.warn("Petition not found for goal check");
    return;
  }

  const result = await prisma.signatures.aggregate({
    where: { petition_id: petitionId },
    _sum: { amount: true },
  });

  const totalAmount = Number(result._sum.amount || 0);

  if (petition.goal && petition.goal > 0 && totalAmount >= petition.goal) {
    const creatorProfile = await prisma.user.findUnique({
      where: { id: petition.user_id },
      select: { email: true, fullName: true },
    });

    if (creatorProfile?.email && creatorProfile?.fullName) {
      try {
        const { sendPetitionGoalReachedEmail } =
          await import("@/services/mail");

        const petitionUrl = `${
          process.env.NEXT_PUBLIC_APP_URL || "https://www.refreeg.com"
        }/petitions/${petitionId}`;

        await sendPetitionGoalReachedEmail(
          creatorProfile.email,
          creatorProfile.fullName,
          petition.title,
          petitionUrl,
          totalAmount,
          petition.goal,
        );
      } catch (emailError) {
        console.error(
          "Failed to send petition goal reached email:",
          emailError,
        );
      }
    }
  }
}
