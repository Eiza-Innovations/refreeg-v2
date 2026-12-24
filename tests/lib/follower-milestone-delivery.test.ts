/** @jest-environment node */
jest.mock("@/lib/prisma", () => ({
  prisma: {
    web_push_events: { findMany: jest.fn(), updateMany: jest.fn() },
    cause: { findUnique: jest.fn() },
    campaign_follows: { findMany: jest.fn() },
  },
}));
jest.mock("@/services/mail", () => ({ sendMilestoneEmail: jest.fn() }));
import { prisma } from "@/lib/prisma";
import { sendMilestoneEmail } from "@/services/mail";
import { processFollowerMilestoneEmails } from "@/lib/donations/follower-milestones";

const events = prisma.web_push_events as any;
const send = sendMilestoneEmail as jest.Mock;

describe("follower milestone delivery", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    events.findMany.mockResolvedValue([
      {
        key: "email:follower:campaign:50",
        target_id: "campaign",
        cursor: null,
        payload: { threshold: 50 },
      },
    ]);
    events.updateMany.mockResolvedValue({ count: 1 });
    (prisma.cause.findUnique as jest.Mock).mockResolvedValue({
      title: "Campaign",
      deleted_at: null,
    });
    (prisma.campaign_follows.findMany as jest.Mock).mockResolvedValue([
      { id: "first", email: "first@example.com" },
      { id: "second", email: "second@example.com" },
    ]);
  });
  it("persists only confirmed progress and schedules a retry after SMTP failure", async () => {
    send
      .mockResolvedValueOnce({ success: true })
      .mockResolvedValueOnce({ success: false });
    await processFollowerMilestoneEmails();
    const writes = events.updateMany.mock.calls.map(([arg]: any[]) => arg);
    expect(writes.some((arg: any) => arg.data.cursor === "first")).toBe(true);
    expect(writes.some((arg: any) => arg.data.cursor === "second")).toBe(false);
    expect(writes.some((arg: any) => arg.data.processed_at)).toBe(false);
    expect(writes.at(-1).where.cursor).toBe("first");
    expect(writes.at(-1).data.next_attempt_at).toBeInstanceOf(Date);
  });
  it("does not send if the claim was taken by another worker", async () => {
    events.updateMany.mockResolvedValueOnce({ count: 0 });
    await processFollowerMilestoneEmails();
    expect(send).not.toHaveBeenCalled();
  });
});
