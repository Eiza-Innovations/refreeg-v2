/** @jest-environment node */
jest.mock("@/lib/prisma", () => ({
  prisma: {
    breetWebhookEvent: {
      upsert: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
    },
  },
}));
jest.mock("@/lib/payments/breet-processing", () => ({
  breetEnvironment: () => "sandbox",
  processBreetTrade: jest.fn(),
  processBreetSettlement: jest.fn(),
}));
import { prisma } from "@/lib/prisma";
import { processBreetTrade } from "@/lib/payments/breet-processing";
import {
  enqueueBreetEvent,
  attemptBreetEvent,
} from "@/lib/payments/breet-inbox";
const event = {
  id: "trade1",
  event: "trade.completed",
  eventId: "event1",
  eventTime: "2026-12-01T10:00:00Z",
};
describe("Breet webhook inbox", () => {
  beforeEach(() => jest.clearAllMocks());
  it("deduplicates using provider event ID and drops sensitive fields", async () => {
    await enqueueBreetEvent({
      ...event,
      accountNumber: "1234567890",
      secret: "secret",
    });
    expect(prisma.breetWebhookEvent.upsert).toHaveBeenCalledWith({
      where: {
        environment_eventId: { environment: "sandbox", eventId: "event1" },
      },
      create: { environment: "sandbox", eventId: "event1", payload: event },
      update: {},
    });
  });
  it("leaves a verification failure pending for retry", async () => {
    (prisma.breetWebhookEvent.findUnique as jest.Mock).mockResolvedValue({
      payload: event,
      attempts: 0,
      processedAt: null,
    });
    (processBreetTrade as jest.Mock).mockRejectedValueOnce(
      new Error("Temporary outage"),
    );
    expect(await attemptBreetEvent("event1")).toBe(false);
    expect(prisma.breetWebhookEvent.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          nextAttemptAt: expect.any(Date),
          attempts: { increment: 1 },
        }),
      }),
    );
  });
  it("skips an already processed event", async () => {
    (prisma.breetWebhookEvent.findUnique as jest.Mock).mockResolvedValue({
      payload: event,
      processedAt: new Date(),
    });
    expect(await attemptBreetEvent("event1")).toBe(true);
    expect(processBreetTrade).not.toHaveBeenCalled();
  });
});
