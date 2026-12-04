import { prisma } from "@/lib/prisma";
import { getBaseURL } from "@/lib/utils";
import { sendMail } from "@/services/mail";

/**
 * Thanks a signer. Server only, so the recipient is always someone who has
 * just signed and cannot be chosen from the browser.
 */
export async function sendPetitionSignedEmail(
  petitionId: string,
  signer: { name: string; email: string; isAnonymous: boolean },
) {
  const petition = await prisma.petitions.findUnique({
    where: { id: petitionId },
    select: { title: true },
  });
  if (!petition) return;

  await sendMail({
    to: signer.email,
    subject: "Thank you for signing! ✍️",
    templateName: "petition-signed",
    context: {
      userName: signer.isAnonymous ? "Supporter" : signer.name,
      petitionName: petition.title,
      petitionUrl: `${getBaseURL()}/petitions/${petitionId}`,
      isAnonymous: signer.isAnonymous,
      currentYear: new Date().getFullYear(),
    },
  });
}
