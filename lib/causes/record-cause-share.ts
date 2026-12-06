import { prisma } from "@/lib/prisma";

/**
 * Counts a share and, when a verified user id is given, rewards it.
 * Trusts `userId`: call only from code that authenticated it, never expose
 * it as a server action.
 */
export async function recordCauseShare(
  causeId: string,
  userId?: string,
): Promise<void> {
  try {
    await prisma.cause.update({
      where: { id: causeId },
      data: { shared: { increment: 1 } },
    });
    if (!userId) return;

    try {
      const { recordEventCore: recordEvent } =
        await import("@/lib/rewards/reward-core");
      await recordEvent({
        type: "share",
        userId,
        metadata: { cause_id: causeId },
      });
    } catch (eventError) {
      console.error("Error recording share event:", eventError);
    }

    try {
      const { eventBus } = await import("@/lib/event-bus");
      eventBus.emit("share", {
        type: "share",
        data: { cause_id: causeId, user_id: userId },
        timestamp: new Date().toISOString(),
      });
    } catch (e) {
      console.error("Error emitting share SSE:", e);
    }
  } catch (error) {
    console.error("Error saving cause share:", error);
    throw error;
  }
}
