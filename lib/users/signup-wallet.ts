import "server-only";
import { prisma } from "@/lib/prisma";

/**
 * Initialize wallet for new user with signup bonus
 */
export async function initializeUserWallet(
  userId: string,
  signupBonus: number = 0,
) {
  try {
    const existingWallet = await prisma.userWallet.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (existingWallet) {
      return existingWallet;
    }

    const newWallet = await prisma.userWallet.create({
      data: {
        userId,
        balance: signupBonus,
      },
    });

    await prisma.userStreak.create({
      data: {
        userId,
        weeklyStreak: 0,
        isMonthlyActive: false,
        lastActiveDate: new Date(),
      },
    });

    return newWallet;
  } catch (error) {
    console.error("Error in initializeUserWallet:", error);
  }
}
