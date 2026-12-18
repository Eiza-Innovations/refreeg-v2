/**
 * @jest-environment node
 */
jest.mock("@/lib/auth/admin-auth", () => ({
  requireAdminOrManager: jest.fn(),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    petitions: { findMany: jest.fn(), update: jest.fn() },
    petition_edits: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    petition_edit_sections: { deleteMany: jest.fn() },
    petition_sections: { deleteMany: jest.fn(), createMany: jest.fn() },
    $transaction: jest.fn(),
  },
}));

jest.mock("@/services/mail", () => ({
  sendPetitionApprovedEmailForUser: jest.fn(),
  sendPetitionRejectedEmailForUser: jest.fn(),
}));

jest.mock("@/lib/admin/activity-log", () => ({
  logAdminActivity: jest.fn(),
}));

jest.mock("@/lib/admin/review-decisions", () => ({
  recordReviewDecision: jest.fn(),
}));

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { requireAdminOrManager } from "@/lib/auth/admin-auth";
import { prisma } from "@/lib/prisma";
import {
  sendPetitionApprovedEmailForUser,
  sendPetitionRejectedEmailForUser,
} from "@/services/mail";
import { logAdminActivity } from "@/lib/admin/activity-log";
import { recordReviewDecision } from "@/lib/admin/review-decisions";
import {
  listAdminPetitions,
  getPetitionEdits,
  updatePetitionStatus,
} from "@/actions/admin/admin-petition-actions";

const PETITION = "11111111-1111-4111-8111-111111111111";
const owner = {
  fullName: "Creator",
  email: "creator@test.com",
  profilePhoto: null,
};
const db = prisma as unknown as Record<string, Record<string, jest.Mock>> & {
  $transaction: jest.Mock;
};

describe("admin-petition-actions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (requireAdminOrManager as jest.Mock).mockResolvedValue({ id: "admin-1" });
    db.$transaction.mockImplementation((run) => run(prisma));
  });

  describe("access", () => {
    it.each([
      ["listAdminPetitions", () => listAdminPetitions()],
      ["getPetitionEdits", () => getPetitionEdits()],
      [
        "updatePetitionStatus",
        () => updatePetitionStatus(PETITION, "approved"),
      ],
    ])(
      "%s rejects callers who are not admin or manager",
      async (_name, call) => {
        (requireAdminOrManager as jest.Mock).mockRejectedValue(
          new Error("Admin or manager access required"),
        );

        await expect(call()).rejects.toThrow(
          "Admin or manager access required",
        );
      },
    );
  });

  describe("listAdminPetitions", () => {
    it("returns petitions with creator details, filtered by status", async () => {
      db.petitions.findMany.mockResolvedValue([
        { id: "p1", title: "Save Park", goal: 1000, raised: 250, user: owner },
      ]);

      const result = await listAdminPetitions("pending");

      expect(db.petitions.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { status: "pending" } }),
      );
      expect(result[0]).toMatchObject({
        id: "p1",
        goal: 1000,
        raised: 250,
        profiles: {
          full_name: "Creator",
          email: "creator@test.com",
          profile_photo: null,
        },
      });
    });
  });

  describe("getPetitionEdits", () => {
    it("returns pending edits with their sections in one query", async () => {
      db.petition_edits.findMany.mockResolvedValue([
        {
          id: "edit-1",
          goal: 500,
          user: owner,
          petition_edit_sections: [
            { id: "sec-1", heading: "Why", description: "Because" },
          ],
        },
      ]);

      const result = await getPetitionEdits();

      expect(db.petition_edits.findMany).toHaveBeenCalledTimes(1);
      expect(db.petition_edits.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { status: "pending" } }),
      );
      expect(result[0].petition_edit_sections).toHaveLength(1);
      expect(result[0].profiles.full_name).toBe("Creator");
    });
  });

  describe("updatePetitionStatus", () => {
    const petition = { user_id: "user-1", title: "Save Park" };

    it.each([
      ["a malformed petition id", "not-a-uuid", "approved", "Invalid petition"],
      ["an unknown decision", PETITION, "deleted", "Invalid decision"],
    ])(
      "rejects %s without touching the database",
      async (_n, id, status, error) => {
        const result = await updatePetitionStatus(id, status as "approved");

        expect(result).toEqual({ success: false, error });
        expect(db.$transaction).not.toHaveBeenCalled();
      },
    );

    it("approves without a pending edit and emails the owner", async () => {
      db.petition_edits.findFirst.mockResolvedValue(null);
      db.petitions.update.mockResolvedValue(petition);

      const result = await updatePetitionStatus(PETITION, "approved");

      expect(result).toEqual({ success: true });
      expect(db.petition_edit_sections.deleteMany).not.toHaveBeenCalled();
      expect(sendPetitionApprovedEmailForUser).toHaveBeenCalledWith("user-1", {
        petitionName: "Save Park",
      });
      expect(revalidatePath).toHaveBeenCalledWith("/dashboard/admin/petitions");
      expect(logAdminActivity).toHaveBeenCalledWith(
        "approve-petition",
        "admin-1",
      );
      expect(recordReviewDecision).toHaveBeenCalledWith(
        expect.objectContaining({ decision: "approved", editReview: false }),
      );
    });

    it("applies a pending edit: swaps sections and removes the edit", async () => {
      db.petition_edits.findFirst.mockResolvedValue({
        id: "edit-1",
        title: "New title",
        goal: 500,
        multimedia: ["b.jpg"],
        video_links: [],
        petition_edit_sections: [{ heading: "S1", description: "one" }],
      });
      db.petitions.update.mockResolvedValue(petition);

      await updatePetitionStatus(PETITION, "approved");

      expect(db.petition_edits.delete).toHaveBeenCalledWith({
        where: { id: "edit-1", status: "pending" },
      });
      expect(db.petition_sections.createMany).toHaveBeenCalledWith({
        data: [{ heading: "S1", description: "one", petition_id: PETITION }],
      });
      expect(db.petitions.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            title: "New title",
            multimedia: ["b.jpg"],
            status: "approved",
          }),
        }),
      );
      expect(recordReviewDecision).toHaveBeenCalledWith(
        expect.objectContaining({ editReview: true }),
      );
    });

    it("rejects with a reason and emails the owner", async () => {
      db.petition_edits.findFirst.mockResolvedValue(null);
      db.petitions.update.mockResolvedValue(petition);

      const result = await updatePetitionStatus(
        PETITION,
        "rejected",
        "Incomplete",
      );

      expect(result).toEqual({ success: true });
      expect(sendPetitionRejectedEmailForUser).toHaveBeenCalledWith("user-1", {
        petitionName: "Save Park",
        rejectionReason: "Incomplete",
      });
      expect(logAdminActivity).toHaveBeenCalledWith(
        "reject-petition",
        "admin-1",
      );
    });

    it("says so when a second reviewer already decided", async () => {
      db.petition_edits.findFirst.mockResolvedValue({
        id: "edit-1",
        petition_edit_sections: [],
      });
      db.petition_edits.delete.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError("gone", {
          code: "P2025",
          clientVersion: "test",
        }),
      );
      jest.spyOn(console, "error").mockImplementation(() => undefined);

      const result = await updatePetitionStatus(PETITION, "approved");

      expect(result).toEqual({
        success: false,
        error: "This petition was already reviewed or no longer exists",
      });
      expect(sendPetitionApprovedEmailForUser).not.toHaveBeenCalled();
      expect(logAdminActivity).not.toHaveBeenCalled();
    });

    it("keeps the decision when the email fails", async () => {
      db.petition_edits.findFirst.mockResolvedValue(null);
      db.petitions.update.mockResolvedValue(petition);
      (sendPetitionApprovedEmailForUser as jest.Mock).mockRejectedValue(
        new Error("smtp down"),
      );
      jest.spyOn(console, "error").mockImplementation(() => undefined);

      const result = await updatePetitionStatus(PETITION, "approved");

      expect(result).toEqual({ success: true });
      expect(logAdminActivity).toHaveBeenCalled();
    });
  });
});
