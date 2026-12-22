/**
 * @jest-environment node
 */
jest.mock("@/lib/notifications/web-push-events", () => ({
  recordWebEvent: jest.fn().mockResolvedValue(undefined),
  recordCampaignFunding: jest.fn().mockResolvedValue(undefined),
  recordWishlistFunding: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@/lib/auth/require-kyc", () => ({
  getCreationBlock: jest.fn().mockResolvedValue(null),
}));
jest.mock("@/lib/organizations/organization-mail", () => ({
  notifyManagersOfCreation: jest.fn(),
}));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    cause: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
    },
    cause_edits: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    cause_sections: { createMany: jest.fn(), deleteMany: jest.fn() },
    cause_edit_sections: { createMany: jest.fn(), findMany: jest.fn() },
    campaign_follows: { findFirst: jest.fn(), upsert: jest.fn() },
    donation: { groupBy: jest.fn().mockResolvedValue([]) },
    crypto_donations: { groupBy: jest.fn().mockResolvedValue([]) },
    user: { findUnique: jest.fn() },
    $transaction: jest.fn(),
  },
}));

jest.mock("@/lib/causes/remove-cause", () => {
  class CauseDeleteBlockedError extends Error {}
  return { CauseDeleteBlockedError, removeCause: jest.fn() };
});

jest.mock("@/actions/users/auth-actions", () => ({
  getCurrentUser: jest.fn(),
}));

jest.mock("@/lib/auth/auth", () => ({
  auth: jest.fn(),
}));

jest.mock("@/lib/auth/admin-auth", () => ({
  isAdminOrManager: jest.fn(),
}));

jest.mock("next/server", () => ({
  ...jest.requireActual("next/server"),
  after: (fn: () => unknown) => fn(),
}));

jest.mock("@/lib/media/cause-image-render", () => ({
  warmCauseImage: jest.fn().mockResolvedValue("rendered"),
}));

jest.mock("@/services/mail", () => ({
  sendCauseSubmissionAdminNotification: jest.fn().mockResolvedValue(undefined),
  sendCauseRejectedEmailForUser: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@/lib/s3/s3-utils", () => ({
  uploadToS3: jest.fn().mockResolvedValue(undefined),
  generateS3Key: jest.fn(() => "causes/user/cause/image.jpg"),
}));

jest.mock("@/lib/locations/campaign-location", () => ({
  resolveCampaignLocation: jest.fn(async (location?: string) =>
    location?.trim() ? location.trim() : "Lagos, Lagos, Nigeria",
  ),
  resolveDeviceCampaignLocation: jest.fn(async () => "Lagos, Lagos, Nigeria"),
}));

import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth/auth";
import { getCurrentUser } from "@/actions/users/auth-actions";
import { isAdminOrManager } from "@/lib/auth/admin-auth";
import { sendCauseRejectedEmailForUser } from "@/services/mail";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  CauseDeleteBlockedError,
  removeCause,
} from "@/lib/causes/remove-cause";
import { warmCauseImage } from "@/lib/media/cause-image-render";
import { createCause, updateCause } from "@/actions/causes/cause-actions";
import { getCause } from "@/actions/causes/cause-detail-actions";
import {
  listCauses,
  countCauses,
  getUserCauses,
} from "@/actions/causes/cause-list-actions";
import {
  updateCauseStatus,
  getCauseEdits,
  deleteCause,
  updateCauseTrustMetrics,
} from "@/actions/causes/cause-moderation-actions";
import { resolveDeviceCampaignLocation } from "@/lib/locations/campaign-location";

const VALID_UUID = "550e8400-e29b-41d4-a716-446655440000";
const mockGetCurrentUser = getCurrentUser as jest.Mock;
const mockIsAdminOrManager = isAdminOrManager as jest.Mock;
const mockPrisma = prisma as unknown as {
  cause: {
    findUnique: jest.Mock;
    findFirst: jest.Mock;
    findMany: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    delete: jest.Mock;
    count: jest.Mock;
  };
  cause_edits: {
    findFirst: jest.Mock;
    findMany: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    delete: jest.Mock;
  };
  cause_sections: { createMany: jest.Mock; deleteMany: jest.Mock };
  cause_edit_sections: { createMany: jest.Mock; findMany: jest.Mock };
  campaign_follows: { findFirst: jest.Mock; upsert: jest.Mock };
  user: { findUnique: jest.Mock };
  $transaction: jest.Mock;
};

const basePrismaCause = {
  id: VALID_UUID,
  userId: "owner-1",
  title: "Test Cause",
  category: "education",
  goal: 10000,
  raised: 500,
  shared: 0,
  status: "approved",
  createdAt: new Date("2026-01-01"),
  updatedAt: new Date("2026-01-02"),
  start_date: null,
  end_date: null,
  multimedia: [],
  videoLinks: [],
  user: {
    fullName: "Owner",
    email: "owner@example.com",
    username: "owner",
    subAccountCode: "SUB123",
    profilePhoto: null,
  },
  sections: [],
};

describe("cause-actions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetCurrentUser.mockResolvedValue(null);
    mockIsAdminOrManager.mockResolvedValue(false);
  });

  describe("getCause", () => {
    it("looks up by slug when id is not a UUID", async () => {
      mockPrisma.cause.findUnique.mockResolvedValue(null);

      const result = await getCause("help-flood-victims");

      expect(result).toBeNull();
      expect(mockPrisma.cause.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { slug: "help-flood-victims" },
        }),
      );
    });

    it("returns null when cause does not exist", async () => {
      mockPrisma.cause.findUnique.mockResolvedValue(null);

      const result = await getCause(VALID_UUID);

      expect(result).toBeNull();
      expect(mockPrisma.cause.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: VALID_UUID },
        }),
      );
    });

    it("redirects when pending cause is viewed by non-owner non-admin", async () => {
      mockPrisma.cause.findUnique.mockResolvedValue({
        ...basePrismaCause,
        status: "pending",
      });
      mockGetCurrentUser.mockResolvedValue({ id: "other-user" });

      await getCause(VALID_UUID);

      expect(redirect).toHaveBeenCalledWith("/");
    });

    it("returns cause with user details for approved cause", async () => {
      mockPrisma.cause.findUnique.mockResolvedValue({
        ...basePrismaCause,
        slug: "test-cause",
      });
      mockGetCurrentUser.mockResolvedValue({ id: "viewer-1" });
      mockPrisma.campaign_follows.findFirst.mockResolvedValue(null);

      const result = await getCause(VALID_UUID);

      expect(result).toEqual(
        expect.objectContaining({
          id: VALID_UUID,
          title: "Test Cause",
          slug: "test-cause",
          user: expect.objectContaining({
            name: "Owner",
            email: "owner@example.com",
          }),
          isFollowing: false,
        }),
      );
    });

    it("resolves an approved cause by slug", async () => {
      mockPrisma.cause.findUnique.mockResolvedValue({
        ...basePrismaCause,
        slug: "test-cause",
      });
      mockGetCurrentUser.mockResolvedValue({ id: "viewer-1" });
      mockPrisma.campaign_follows.findFirst.mockResolvedValue(null);

      const result = await getCause("test-cause");

      expect(result?.id).toBe(VALID_UUID);
      expect(mockPrisma.cause.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { slug: "test-cause" },
        }),
      );
    });
  });

  describe("createCause", () => {
    beforeEach(() => {
      (auth as jest.Mock).mockResolvedValue({ user: { id: "owner-1" } });
    });

    it("rejects unauthenticated or mismatched callers and foreign media keys", async () => {
      (auth as jest.Mock).mockResolvedValueOnce(null);
      await expect(
        createCause("owner-1", { location: "Lagos" } as any),
      ).rejects.toThrow(/signed in/i);

      await expect(
        createCause("owner-1", {
          title: "Stolen Key Cause",
          category: "tech",
          goal: 1000,
          location: "Lagos",
          coverImage: "uploads/causes/other-user/draft-id/images/cover.jpg",
          sections: [],
        } as any),
      ).rejects.toThrow("Invalid campaign media upload key");
    });

    it.each([undefined, "   ", "x".repeat(101)])(
      "rejects invalid manual location %s",
      async (location) => {
        await expect(
          createCause("owner-1", { location } as any),
        ).rejects.toThrow(/location/i);
        expect(mockPrisma.$transaction).not.toHaveBeenCalled();
      },
    );
    it("creates a cause without media uploads", async () => {
      const createdCause = {
        ...basePrismaCause,
        status: "pending",
        goal: 5000,
        slug: "new-cause",
      };
      const createRecord = jest.fn().mockResolvedValue(createdCause);
      mockPrisma.cause.findFirst.mockResolvedValue(null);
      mockPrisma.$transaction.mockImplementation(async (callback) =>
        callback({
          cause: {
            create: createRecord,
          },
          cause_sections: { createMany: jest.fn() },
        }),
      );
      mockPrisma.user.findUnique.mockResolvedValue({
        fullName: "Creator",
        email: "creator@example.com",
      });

      const result = await createCause("owner-1", {
        title: "New Cause",
        category: "health",
        goal: 5000,
        sections: [],
        location: "  My town, Nigeria  ",
      } as any);

      expect(result).toEqual(
        expect.objectContaining({
          title: "Test Cause",
          status: "pending",
          goal: 5000,
        }),
      );
      expect(revalidatePath).toHaveBeenCalledWith("/dashboard/causes");
      expect(resolveDeviceCampaignLocation).not.toHaveBeenCalled();
      expect(createRecord).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ location: "My town, Nigeria" }),
        }),
      );
    });

    it("creates a cause with direct S3 key strings for coverImage and multimedia", async () => {
      let causeCreateData: any = null;
      mockPrisma.cause.findFirst.mockResolvedValue(null);
      mockPrisma.$transaction.mockImplementation(async (callback) =>
        callback({
          cause: {
            create: jest.fn().mockImplementation(async ({ data }) => {
              causeCreateData = data;
              return {
                ...basePrismaCause,
                ...data,
              };
            }),
          },
          cause_sections: { createMany: jest.fn() },
        }),
      );
      mockPrisma.user.findUnique.mockResolvedValue({
        fullName: "Creator",
        email: "creator@example.com",
      });

      const s3CoverKey = "uploads/causes/owner-1/draft-id/images/cover.jpg";
      const s3GalleryKey =
        "uploads/causes/owner-1/draft-id/images/gallery1.jpg";

      await createCause("owner-1", {
        title: "S3 Key Cause",
        category: "tech",
        goal: 10000,
        currency: "NGN",
        coverImage: s3CoverKey,
        multimedia: [s3GalleryKey],
        sections: [],
        location: "Lagos, Nigeria",
        deviceLocation: {
          latitude: 6.5244,
          longitude: 3.3792,
          accuracy: 50,
          capturedAt: Date.now(),
        },
      } as any);

      expect(causeCreateData).toBeDefined();
      expect(causeCreateData.image).toBe(s3CoverKey);
      expect(causeCreateData.multimedia).toEqual([s3GalleryKey]);
      expect(warmCauseImage).toHaveBeenCalledWith(s3CoverKey);
    });
  });

  describe("updateCause", () => {
    beforeEach(() => {
      (auth as jest.Mock).mockResolvedValue({ user: { id: "owner-1" } });
      mockPrisma.cause.findUnique.mockResolvedValue({
        id: VALID_UUID,
        userId: "owner-1",
      });
    });

    it("throws when the caller does not own the cause", async () => {
      mockPrisma.cause.findUnique.mockResolvedValue({
        id: VALID_UUID,
        userId: "someone-else",
      });

      await expect(
        updateCause(VALID_UUID, "owner-1", { title: "Updated" } as any),
      ).rejects.toThrow("campaigns you own");
    });

    it("throws when a pending edit already exists", async () => {
      mockPrisma.cause_edits.findFirst.mockResolvedValue({ id: "edit-1" });

      await expect(
        updateCause(VALID_UUID, "owner-1", { title: "Updated" } as any),
      ).rejects.toThrow("You already have a pending edit");
    });

    it("refuses an edit queued while this one was being prepared", async () => {
      mockPrisma.cause_edits.findFirst.mockResolvedValue(null);
      const create = jest.fn();
      mockPrisma.$transaction.mockImplementation(async (callback) =>
        callback({
          $queryRaw: jest.fn(),
          cause_edits: {
            findFirst: jest.fn().mockResolvedValue({ id: "edit-1" }),
            create,
          },
        }),
      );

      await expect(
        updateCause(VALID_UUID, "owner-1", { title: "Updated" } as any),
      ).rejects.toThrow("You already have a pending edit");
      expect(create).not.toHaveBeenCalled();
    });

    it("creates a pending cause edit", async () => {
      mockPrisma.cause_edits.findFirst.mockResolvedValue(null);
      const edit = { id: "edit-1", status: "pending" };
      mockPrisma.$transaction.mockImplementation(async (callback) =>
        callback({
          $queryRaw: jest.fn(),
          cause_edits: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue(edit),
          },
          cause_edit_sections: { createMany: jest.fn() },
        }),
      );
      mockPrisma.user.findUnique.mockResolvedValue({
        fullName: "Owner",
        email: "owner@example.com",
      });

      const result = await updateCause(VALID_UUID, "owner-1", {
        title: "Updated Title",
        category: "health",
        goal: 8000,
      } as any);

      expect(result).toEqual(edit);
      expect(revalidatePath).toHaveBeenCalledWith("/dashboard/causes");
    });

    it("creates a pending cause edit with direct S3 key string for coverImage", async () => {
      let editCreateData: any = null;
      mockPrisma.cause_edits.findFirst.mockResolvedValue(null);
      const edit = { id: "edit-2", status: "pending" };
      mockPrisma.$transaction.mockImplementation(async (callback) =>
        callback({
          $queryRaw: jest.fn(),
          cause_edits: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockImplementation(async ({ data }) => {
              editCreateData = data;
              return edit;
            }),
          },
          cause_edit_sections: { createMany: jest.fn() },
        }),
      );
      mockPrisma.user.findUnique.mockResolvedValue({
        fullName: "Owner",
        email: "owner@example.com",
      });

      const s3CoverKey = "uploads/causes/owner-1/edit-id/images/cover.jpg";

      await updateCause(VALID_UUID, "owner-1", {
        title: "Updated Title",
        category: "health",
        goal: 8000,
        coverImage: s3CoverKey,
      } as any);

      expect(editCreateData).toBeDefined();
      expect(editCreateData.image).toBe(s3CoverKey);
    });
  });

  describe("listCauses", () => {
    it("defaults to approved status for public listing", async () => {
      mockPrisma.cause.findMany.mockResolvedValue([
        {
          ...basePrismaCause,
          user: {
            fullName: "Owner",
            email: "owner@example.com",
            profilePhoto: null,
          },
        },
      ]);

      const result = await listCauses();

      expect(mockPrisma.cause.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ status: "approved" }),
        }),
      );
      expect(result).toHaveLength(1);
    });

    it("filters expired causes from public results", async () => {
      mockPrisma.cause.findMany.mockResolvedValue([
        {
          ...basePrismaCause,
          end_date: new Date("2020-01-01"),
          user: { fullName: "A", email: "a@test.com", profilePhoto: null },
        },
        {
          ...basePrismaCause,
          id: "550e8400-e29b-41d4-a716-446655440001",
          end_date: null,
          user: { fullName: "B", email: "b@test.com", profilePhoto: null },
        },
      ]);

      const result = await listCauses();

      expect(result).toHaveLength(1);
    });
  });

  describe("countCauses", () => {
    it("counts approved non-expired causes by default", async () => {
      mockPrisma.cause.count.mockResolvedValue(12);

      const result = await countCauses();

      expect(result).toBe(12);
      expect(mockPrisma.cause.count).toHaveBeenCalledWith({
        where: expect.objectContaining({ status: "approved" }),
      });
    });
  });

  describe("updateCauseStatus", () => {
    it("throws when user is not authenticated", async () => {
      mockGetCurrentUser.mockResolvedValue(null);

      await expect(updateCauseStatus(VALID_UUID, "approved")).rejects.toThrow(
        "Not authenticated",
      );
    });

    it("throws when user is not admin or manager", async () => {
      mockGetCurrentUser.mockResolvedValue({ id: "user-1" });
      mockIsAdminOrManager.mockResolvedValue(false);

      await expect(updateCauseStatus(VALID_UUID, "approved")).rejects.toThrow(
        "Unauthorized",
      );
    });

    it("approves cause without pending edit", async () => {
      mockPrisma.$transaction.mockImplementation(async (callback) =>
        callback({ cause: mockPrisma.cause }),
      );
      mockGetCurrentUser.mockResolvedValue({ id: "admin-1" });
      mockIsAdminOrManager.mockResolvedValue(true);
      mockPrisma.cause_edits.findFirst.mockResolvedValue(null);
      mockPrisma.cause.update.mockResolvedValue({
        ...basePrismaCause,
        status: "approved",
      });

      const result = await updateCauseStatus(VALID_UUID, "approved");

      expect(result.status).toBe("approved");
      expect(revalidatePath).toHaveBeenCalledWith("/dashboard/admin/causes");
    });

    it("rejects cause and sends rejection email", async () => {
      mockGetCurrentUser.mockResolvedValue({ id: "admin-1" });
      mockIsAdminOrManager.mockResolvedValue(true);
      mockPrisma.cause_edits.findFirst.mockResolvedValue(null);
      mockPrisma.cause.update.mockResolvedValue({
        ...basePrismaCause,
        status: "rejected",
        userId: "owner-1",
        title: "Rejected Cause",
      });

      const result = await updateCauseStatus(
        VALID_UUID,
        "rejected",
        "Incomplete info",
      );

      expect(result.status).toBe("rejected");
      expect(sendCauseRejectedEmailForUser).toHaveBeenCalledWith(
        "owner-1",
        expect.objectContaining({
          causeName: "Rejected Cause",
          rejectionReason: "Incomplete info",
        }),
      );
    });
  });

  describe("getCauseEdits", () => {
    it("throws when caller is not an admin or manager", async () => {
      mockGetCurrentUser.mockResolvedValueOnce(null);
      await expect(getCauseEdits()).rejects.toThrow("Not authenticated");

      mockGetCurrentUser.mockResolvedValueOnce({ id: "user-1" });
      mockIsAdminOrManager.mockResolvedValueOnce(false);
      await expect(getCauseEdits()).rejects.toThrow("Unauthorized");
    });

    it("returns pending edits with profile mapping", async () => {
      mockGetCurrentUser.mockResolvedValue({ id: "admin-1" });
      mockIsAdminOrManager.mockResolvedValue(true);
      mockPrisma.cause_edits.findMany.mockResolvedValue([
        {
          id: "edit-1",
          status: "pending",
          user: {
            fullName: "Editor",
            email: "editor@example.com",
            profilePhoto: null,
          },
          sections: [{ id: "s1", heading: "About", description: "Details" }],
        },
      ]);

      const result = await getCauseEdits();

      expect(result[0]).toEqual(
        expect.objectContaining({
          profiles: {
            full_name: "Editor",
            email: "editor@example.com",
            profile_photo: null,
          },
          cause_edit_sections: [expect.objectContaining({ heading: "About" })],
        }),
      );
    });
  });

  describe("getUserCauses", () => {
    it("returns mapped causes for a user", async () => {
      mockPrisma.cause.findMany.mockResolvedValue([basePrismaCause]);

      const result = await getUserCauses("owner-1");

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual(
        expect.objectContaining({ id: VALID_UUID, title: "Test Cause" }),
      );
    });
  });

  describe("deleteCause", () => {
    beforeEach(() => {
      mockGetCurrentUser.mockResolvedValue({ id: "owner-1" });
      mockPrisma.cause.findUnique.mockResolvedValue({ userId: "owner-1" });
      (removeCause as jest.Mock).mockResolvedValue(undefined);
    });

    it("lets the owner delete a cause", async () => {
      await deleteCause(VALID_UUID);

      expect(removeCause).toHaveBeenCalledWith(VALID_UUID, {
        deletedBy: "owner",
        deletedReason: "owner deleted campaign",
      });
      expect(revalidatePath).toHaveBeenCalledWith("/dashboard/causes");
    });

    it("lets an admin delete someone else's cause", async () => {
      mockGetCurrentUser.mockResolvedValue({ id: "admin-1" });
      mockIsAdminOrManager.mockResolvedValue(true);

      await deleteCause(VALID_UUID);

      expect(removeCause).toHaveBeenCalled();
    });

    it("rejects other users", async () => {
      mockGetCurrentUser.mockResolvedValue({ id: "stranger-1" });

      await expect(deleteCause(VALID_UUID)).rejects.toThrow(
        "You can only delete your own campaigns",
      );
      expect(removeCause).not.toHaveBeenCalled();
    });

    it("rejects signed-out callers", async () => {
      mockGetCurrentUser.mockResolvedValue(null);

      await expect(deleteCause(VALID_UUID)).rejects.toThrow(
        "Not authenticated",
      );
      expect(removeCause).not.toHaveBeenCalled();
    });

    it("shows the reason when a campaign cannot be deleted", async () => {
      (removeCause as jest.Mock).mockRejectedValue(
        new CauseDeleteBlockedError("Has donations"),
      );

      await expect(deleteCause(VALID_UUID)).rejects.toThrow("Has donations");
    });

    it("hides database errors behind a stable message", async () => {
      (removeCause as jest.Mock).mockRejectedValue(new Error("P2003 raw"));
      const log = jest.spyOn(console, "error").mockImplementation(() => {});

      await expect(deleteCause(VALID_UUID)).rejects.toThrow(
        "Could not delete this campaign. Please try again.",
      );
      log.mockRestore();
    });
  });

  describe("updateCauseTrustMetrics", () => {
    it("throws when caller is not admin", async () => {
      mockGetCurrentUser.mockResolvedValue({ id: "user-1" });
      mockIsAdminOrManager.mockResolvedValue(false);

      await expect(
        updateCauseTrustMetrics(VALID_UUID, {
          verified_status: "verified",
        }),
      ).rejects.toThrow("Unauthorized: Only admins can update trust metrics");
    });

    it("updates trust metrics when admin", async () => {
      mockGetCurrentUser.mockResolvedValue({ id: "admin-1" });
      mockIsAdminOrManager.mockResolvedValue(true);
      mockPrisma.cause.update.mockResolvedValue({ id: VALID_UUID });

      await updateCauseTrustMetrics(VALID_UUID, {
        trust_score: {
          impact: "A",
          readability: "A",
          transparency: "High",
        },
        verified_status: "verified",
      });

      expect(mockPrisma.cause.update).toHaveBeenCalledWith({
        where: { id: VALID_UUID },
        data: expect.objectContaining({
          verified_status: "verified",
        }),
      });
      expect(revalidatePath).toHaveBeenCalledWith("/dashboard/admin/causes");
    });
  });
});
