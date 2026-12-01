"use server";

import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import { revalidatePath, revalidateTag } from "next/cache";
import { DISCOVER_CACHE_TAG } from "@/lib/causes/discover-constants";
import { ftsPetitionIds } from "@/lib/causes/search-fts";
import type {
  Petition,
  PetitionWithUser,
  PetitionFormData,
  PetitionFilterOptions,
} from "@/types";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { isOwnUploadKey } from "@/lib/s3/owned-key";
import { getCurrentUser } from "../users/auth-actions";
import { isAdminOrManager } from "../admin/role-actions";
import {
  sendPetitionApprovedEmailForUser,
  sendPetitionRejectedEmailForUser,
} from "@/services/mail";
import { sendPetitionSubmissionAdminNotification } from "@/services/mail";
import { cache } from "react";
import { isUuid } from "@/lib/uuid";
import { removePetition } from "@/lib/petitions/remove-petition";
import { notDeleted } from "@/lib/db/soft-delete";

export async function getPetition(
  petitionId: string,
): Promise<PetitionWithUser | null> {
  if (!isUuid(petitionId)) return null;

  const user = await getCurrentUser();

  const petition = await prisma.petitions.findUnique({
    where: { id: petitionId },
    include: {
      user: {
        select: {
          fullName: true,
          email: true,
          subAccountCode: true,
          profilePhoto: true,
        },
      },
      petition_sections: {
        select: { id: true, heading: true, description: true },
      },
    },
  });

  if (!petition) return null;

  if (petition.deleted_at) {
    const canView = user?.id ? await isAdminOrManager(user.id) : false;
    if (!canView) {
      redirect("/");
      return null;
    }
  }

  if (
    (petition.status === "pending" || petition.status === "rejected") &&
    user?.id !== petition.user_id
  ) {
    const canView = user?.id ? await isAdminOrManager(user.id) : false;
    if (!canView) {
      redirect("/");
      return null;
    }
  }

  return {
    ...petition,
    goal: Number(petition.goal),
    raised: Number(petition.raised),
    created_at: petition.created_at.toISOString(),
    updated_at: petition.updated_at.toISOString(),
    user: {
      name: petition.user?.fullName || "Anonymous",
      email: petition.user?.email || "",
      sub_account_code: petition.user?.subAccountCode || "",
    },
    sections: petition.petition_sections || [],
    multimedia: petition.multimedia || [],
    video_links: petition.video_links || [],
  } as unknown as PetitionWithUser;
}

async function uploadFileToS3(
  file: File,
  userId: string,
  petitionId: string,
  type: "cover" | "additional",
): Promise<string> {
  const ext = file.name.split(".").pop() || "file";
  const uniqueId = randomUUID();
  const isVideo = file.type.startsWith("video/");

  try {
    const { uploadToS3, generateS3Key } = await import("@/lib/s3/s3-utils");

    const s3Key = generateS3Key({
      entityType: "petitions",
      userId,
      entityId: petitionId,
      mediaType: isVideo ? "videos" : "images",
      filename: `${uniqueId}_${type}.${ext}`,
    });

    const buffer = Buffer.from(await file.arrayBuffer());
    await uploadToS3(buffer, s3Key, file.type);
    return s3Key;
  } catch (error: any) {
    console.error("Error uploading file to S3:", error);
    throw error;
  }
}

async function resolvePetitionMedia(
  item: File | string,
  userId: string,
  petitionId: string,
  type: "cover" | "additional",
  allowedExisting: ReadonlySet<string> = new Set(),
): Promise<string> {
  if (typeof item !== "string") {
    return uploadFileToS3(item, userId, petitionId, type);
  }
  const trimmed = item.trim();
  const session = await auth();
  if (
    !session?.user?.id ||
    session.user.id !== userId ||
    (!allowedExisting.has(trimmed) &&
      !isOwnUploadKey(trimmed, "petitions", session.user.id))
  ) {
    throw new Error("Invalid petition upload.");
  }
  return trimmed;
}

export async function createPetition(
  userId: string,
  petitionData: PetitionFormData,
): Promise<Petition> {
  const session = await auth();
  const sessionUserId = session?.user?.id;
  if (!sessionUserId || sessionUserId !== userId) {
    throw new Error("You need to be signed in to create a petition.");
  }

  const petitionId = crypto.randomUUID();
  let coverImageUrl = null;
  if (petitionData.coverImage) {
    coverImageUrl = await resolvePetitionMedia(
      petitionData.coverImage,
      sessionUserId,
      petitionId,
      "cover",
    );
  }

  let daysActive = null;
  if (petitionData.startDate && petitionData.endDate) {
    const startDate =
      petitionData.startDate instanceof Date
        ? petitionData.startDate
        : new Date(petitionData.startDate);
    const endDate =
      petitionData.endDate instanceof Date
        ? petitionData.endDate
        : new Date(petitionData.endDate);

    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      throw new Error("Invalid date format provided");
    }

    daysActive = Math.ceil(
      (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24),
    );
  }

  let multimediaUrls: string[] = [];
  if (
    petitionData.multimedia &&
    Array.isArray(petitionData.multimedia) &&
    petitionData.multimedia.length > 0
  ) {
    try {
      multimediaUrls = await Promise.all(
        petitionData.multimedia.map((file) =>
          resolvePetitionMedia(file, sessionUserId, petitionId, "additional"),
        ),
      );
    } catch (error) {
      console.error("Error uploading multimedia:", error);
      throw error;
    }
  }

  const petition = await prisma.petitions.create({
    data: {
      id: petitionId,
      user_id: userId,
      title: petitionData.title,
      category: petitionData.category,
      goal:
        typeof petitionData.goal === "string"
          ? Number.parseFloat(petitionData.goal)
          : petitionData.goal,
      status: "pending",
      image: coverImageUrl,
      days_active: daysActive,
      multimedia: multimediaUrls,
      video_links: petitionData.video_links || [],
    },
  });

  if (petitionData.sections && petitionData.sections.length > 0) {
    await prisma.petition_sections.createMany({
      data: petitionData.sections.map((section) => ({
        petition_id: petition.id,
        heading: section.heading,
        description: section.description,
      })),
    });
  }

  try {
    const profile = await prisma.user.findUnique({
      where: { id: userId },
      select: { fullName: true, email: true },
    });

    if (profile?.email) {
      const baseUrl =
        process.env.NEXT_PUBLIC_APP_URL || "https://www.refreeg.com";
      const reviewUrl = `${baseUrl}/dashboard/admin/petitions?tab=pending`;

      sendPetitionSubmissionAdminNotification(
        profile.fullName || "User",
        profile.email,
        petitionData.title,
        reviewUrl,
      ).catch((err) => console.error("Background notification error:", err));
    }
  } catch (error) {
    console.error("Error sending petition admin notification:", error);
  }

  revalidatePath("/dashboard/petitions");

  return {
    ...petition,
    goal: Number(petition.goal),
    raised: Number(petition.raised),
    created_at: petition.created_at.toISOString(),
    updated_at: petition.updated_at.toISOString(),
  } as unknown as Petition;
}

export async function updatePetition(
  petitionId: string,
  userId: string,
  petitionData: Partial<PetitionFormData>,
): Promise<Petition> {
  const session = await auth();
  const sessionUserId = session?.user?.id;
  if (!sessionUserId || sessionUserId !== userId) {
    throw new Error("You need to be signed in to edit your own petition.");
  }

  const existingPetition = await prisma.petitions.findUnique({
    where: { id: petitionId },
    select: { user_id: true, image: true, multimedia: true },
  });
  if (!existingPetition) {
    throw new Error("Petition not found.");
  }
  if (existingPetition.user_id !== sessionUserId) {
    throw new Error("You can only request edits for petitions you own.");
  }

  const existingMediaKeys = new Set(
    [
      existingPetition.image,
      ...(Array.isArray(existingPetition.multimedia)
        ? existingPetition.multimedia
        : []),
    ].filter((key): key is string => typeof key === "string" && key.length > 0),
  );

  let coverImageUrl: string | undefined;
  if (petitionData.coverImage) {
    coverImageUrl = await resolvePetitionMedia(
      petitionData.coverImage,
      sessionUserId,
      petitionId,
      "cover",
      existingMediaKeys,
    );
  } else if (petitionData.image) {
    coverImageUrl = await resolvePetitionMedia(
      petitionData.image,
      sessionUserId,
      petitionId,
      "cover",
      existingMediaKeys,
    );
  }

  let daysActive = null;
  if (petitionData.startDate && petitionData.endDate) {
    const startDate =
      petitionData.startDate instanceof Date
        ? petitionData.startDate
        : new Date(petitionData.startDate);
    const endDate =
      petitionData.endDate instanceof Date
        ? petitionData.endDate
        : new Date(petitionData.endDate);

    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      throw new Error("Invalid date format provided");
    }

    daysActive = Math.ceil(
      (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24),
    );
  }

  let multimediaUrls: string[] = [];
  if (
    petitionData.multimedia &&
    Array.isArray(petitionData.multimedia) &&
    petitionData.multimedia.length > 0
  ) {
    try {
      multimediaUrls = await Promise.all(
        petitionData.multimedia.map((file) =>
          resolvePetitionMedia(
            file,
            sessionUserId,
            petitionId,
            "additional",
            existingMediaKeys,
          ),
        ),
      );
    } catch (error) {
      console.error("Error uploading multimedia:", error);
      throw error;
    }
  }

  const editData = {
    original_petition_id: petitionId,
    user_id: userId,
    title: petitionData.title!,
    description: petitionData.description || "",
    category: petitionData.category!,
    goal:
      typeof petitionData.goal === "string"
        ? Number.parseFloat(petitionData.goal)
        : petitionData.goal!,
    image: coverImageUrl || null,
    days_active: daysActive,
    multimedia: multimediaUrls.length > 0 ? multimediaUrls : [],
    video_links: petitionData.video_links || [],
    status: "pending",
  };

  const edit = await prisma.petition_edits.create({
    data: editData,
  });

  if (petitionData.sections && petitionData.sections.length > 0) {
    await prisma.petition_edit_sections.createMany({
      data: petitionData.sections.map((section) => ({
        petition_edit_id: edit.id,
        heading: section.heading,
        description: section.description,
      })),
    });
  }

  revalidatePath("/dashboard/petitions");
  return {
    ...edit,
    goal: Number(edit.goal),
    raised: 0,
    created_at: edit.created_at.toISOString(),
    updated_at: edit.updated_at.toISOString(),
  } as unknown as Petition;
}

export const listPetitions = cache(
  async (options: PetitionFilterOptions = {}): Promise<Petition[]> => {
    const where: any = {};

    Object.assign(where, notDeleted());

    if (options.categories && options.categories.length > 0) {
      where.category = { in: options.categories };
    } else if (options.category && options.category !== "all") {
      where.category = options.category;
    }

    if (options.status) {
      where.status = options.status;
    } else if (!options.userId) {
      where.status = "approved";
    }

    if (options.userId) {
      where.user_id = options.userId;
    }

    if (options.search && options.search.trim()) {
      const needle = options.search.trim();
      const ftsIds = await ftsPetitionIds(needle);
      where.OR = [
        { title: { contains: needle, mode: "insensitive" } },
        { description: { contains: needle, mode: "insensitive" } },
        ...(ftsIds ? [{ id: { in: ftsIds } }] : []),
      ];
    }

    if (options.verifiedOnly) {
      where.user = { isVerified: true };
    }

    let orderBy: any = { created_at: "desc" };
    switch (options.sortBy) {
      case "most-funded":
        orderBy = [{ raised: "desc" }, { created_at: "desc" }];
        break;
      case "latest":
      case "recommended":
      default:
        orderBy = { created_at: "desc" };
        break;
    }

    const petitions = await prisma.petitions.findMany({
      where,
      orderBy,
      take: options.limit || undefined,
      skip: options.offset || undefined,
      include: {
        user: {
          select: {
            fullName: true,
            email: true,
            profilePhoto: true,
            isVerified: true,
          },
        },
      },
    });

    const mapped = petitions.map((p) => ({
      ...p,
      goal: Number(p.goal),
      raised: Number(p.raised),
      created_at: p.created_at.toISOString(),
      updated_at: p.updated_at.toISOString(),
      profiles: p.user
        ? {
            full_name: p.user.fullName || "",
            email: p.user.email || "",
            profile_photo: p.user.profilePhoto || null,
            is_verified: !!p.user.isVerified,
          }
        : undefined,
    })) as unknown as Petition[];

    const isOwnerScoped = !!options.userId;
    return isOwnerScoped
      ? mapped
      : mapped.filter((p) => p.status !== ("expired" as any));
  },
);

async function buildPetitionCountWhere(options: PetitionFilterOptions) {
  const where: any = {};

  Object.assign(where, notDeleted());

  if (options.categories && options.categories.length > 0) {
    where.category = { in: options.categories };
  } else if (options.category && options.category !== "all") {
    where.category = options.category;
  }

  if (options.status) {
    where.status = options.status;
  } else if (!options.userId) {
    where.status = "approved";
  }

  if (options.userId) {
    where.user_id = options.userId;
  }

  if (options.search && options.search.trim()) {
    const needle = options.search.trim();
    const ftsIds = await ftsPetitionIds(needle);
    where.OR = [
      { title: { contains: needle, mode: "insensitive" } },
      { description: { contains: needle, mode: "insensitive" } },
      ...(ftsIds ? [{ id: { in: ftsIds } }] : []),
    ];
  }

  if (options.verifiedOnly) {
    where.user = { isVerified: true };
  }

  return where;
}

export async function countPetitions(
  options: PetitionFilterOptions = {},
): Promise<number> {
  return prisma.petitions.count({
    where: await buildPetitionCountWhere(options),
  });
}

export async function countPetitionsByCategory(
  options: PetitionFilterOptions = {},
): Promise<Record<string, number>> {
  const groups = await prisma.petitions.groupBy({
    by: ["category"],
    where: await buildPetitionCountWhere(options),
    _count: { _all: true },
  });

  const counts: Record<string, number> = {};
  for (const group of groups) {
    counts[group.category] = group._count._all;
  }
  return counts;
}

export async function updatePetitionStatus(
  petitionId: string,
  status: "approved" | "rejected",
  rejectionReason?: string,
): Promise<Petition> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Not authenticated");

  const isAuthorized = await isAdminOrManager(user.id);
  if (!isAuthorized) throw new Error("Unauthorized");

  if (status === "approved") {
    const edit = await prisma.petition_edits.findFirst({
      where: {
        original_petition_id: petitionId,
        status: "pending",
      },
      orderBy: { created_at: "desc" },
      include: {
        petition_edit_sections: {
          select: { heading: true, description: true },
        },
      },
    });

    let updatedPetition;

    if (edit) {
      updatedPetition = await prisma.petitions.update({
        where: { id: petitionId },
        data: {
          title: edit.title,
          description: edit.description,
          category: edit.category,
          goal: edit.goal,
          image: edit.image,
          days_active: edit.days_active,
          multimedia: edit.multimedia || [],
          video_links: edit.video_links || [],
          status: "approved",
          updated_at: new Date(),
        },
      });

      if (edit.petition_edit_sections.length > 0) {
        await prisma.petition_sections.deleteMany({
          where: { petition_id: petitionId },
        });

        await prisma.petition_sections.createMany({
          data: edit.petition_edit_sections.map((s) => ({
            petition_id: petitionId,
            heading: s.heading,
            description: s.description,
          })),
        });
      }

      await prisma.petition_edit_sections.deleteMany({
        where: { petition_edit_id: edit.id },
      });
      await prisma.petition_edits.delete({
        where: { id: edit.id },
      });
    } else {
      updatedPetition = await prisma.petitions.update({
        where: { id: petitionId },
        data: {
          status: "approved",
          updated_at: new Date(),
        },
      });
    }

    try {
      await sendPetitionApprovedEmailForUser(updatedPetition.user_id, {
        petitionName: updatedPetition.title,
      });
    } catch (emailError) {
      console.error("Error sending petition approval email:", emailError);
    }

    revalidatePath("/dashboard/admin/petitions");
    revalidateTag(DISCOVER_CACHE_TAG);
    return {
      ...updatedPetition,
      goal: Number(updatedPetition.goal),
      raised: Number(updatedPetition.raised),
      created_at: updatedPetition.created_at.toISOString(),
      updated_at: updatedPetition.updated_at.toISOString(),
    } as unknown as Petition;
  }

  if (status === "rejected") {
    const edit = await prisma.petition_edits.findFirst({
      where: {
        original_petition_id: petitionId,
        status: "pending",
      },
      orderBy: { created_at: "desc" },
    });

    if (edit) {
      await prisma.petition_edits.update({
        where: { id: edit.id },
        data: {
          status: "rejected",
          rejection_reason: rejectionReason || null,
        },
      });
    }

    const updatedPetition = await prisma.petitions.update({
      where: { id: petitionId },
      data: {
        status: "rejected",
        rejection_reason: rejectionReason || null,
        updated_at: new Date(),
      },
    });

    try {
      await sendPetitionRejectedEmailForUser(updatedPetition.user_id, {
        petitionName: updatedPetition.title,
        rejectionReason: rejectionReason,
      });
    } catch (emailError) {
      console.error("Error sending petition rejection email:", emailError);
    }

    revalidatePath("/dashboard/admin/petitions");
    revalidateTag(DISCOVER_CACHE_TAG);
    return {
      ...updatedPetition,
      goal: Number(updatedPetition.goal),
      raised: Number(updatedPetition.raised),
      created_at: updatedPetition.created_at.toISOString(),
      updated_at: updatedPetition.updated_at.toISOString(),
    } as unknown as Petition;
  }

  throw new Error(`Invalid status value: ${status}`);
}

export async function getPetitionEdits(): Promise<any[]> {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("Not authenticated");
  }
  const authorized = await isAdminOrManager(user.id);
  if (!authorized) {
    throw new Error("Unauthorized: Admin or manager access required");
  }

  const edits = await prisma.petition_edits.findMany({
    where: { status: "pending" },
    orderBy: { created_at: "desc" },
    include: {
      user: {
        select: { fullName: true, email: true, profilePhoto: true },
      },
      petition_edit_sections: {
        select: { id: true, heading: true, description: true },
      },
    },
  });

  return edits.map((edit) => ({
    ...edit,
    goal: Number(edit.goal),
    created_at: edit.created_at.toISOString(),
    updated_at: edit.updated_at.toISOString(),
    profiles: edit.user
      ? {
          full_name: edit.user.fullName,
          email: edit.user.email,
          profile_photo: edit.user.profilePhoto,
        }
      : undefined,
  }));
}

export async function getUserPetitions(userId: string): Promise<Petition[]> {
  const petitions = await prisma.petitions.findMany({
    where: { user_id: userId, deleted_at: null },
    orderBy: { created_at: "desc" },
  });

  if (petitions.length === 0) return [];

  const petitionIds = petitions.map((p) => p.id);
  const aggregatedSignatures = await prisma.signatures.groupBy({
    by: ["petition_id"],
    _count: { petition_id: true },
    where: { petition_id: { in: petitionIds } },
  });

  const signatureCountByPetition: Record<string, number> = {};
  for (const s of aggregatedSignatures) {
    signatureCountByPetition[s.petition_id] = s._count.petition_id;
  }

  return petitions.map((p) => ({
    ...p,
    goal: Number(p.goal),
    raised: Number(p.raised),
    signatures: signatureCountByPetition[p.id] || 0,
    created_at: p.created_at.toISOString(),
    updated_at: p.updated_at.toISOString(),
  })) as unknown as Petition[];
}

export async function deletePetition(petitionId: string): Promise<void> {
  const user = await getCurrentUser();
  if (!user?.id) throw new Error("Not authenticated");

  const petition = await prisma.petitions.findUnique({
    where: { id: petitionId },
    select: { user_id: true, deleted_at: true },
  });
  if (!petition) throw new Error("Petition not found");
  if (petition.deleted_at) throw new Error("Petition already removed");
  const isOwner = petition.user_id === user.id;
  const isAdmin = !isOwner && (await isAdminOrManager(user.id));
  if (!isOwner && !isAdmin) {
    throw new Error("You can only delete your own petitions");
  }

  try {
    await removePetition(petitionId, {
      deletedBy: isOwner ? "owner" : "admin",
      deletedReason: isOwner ? "owner deleted petition" : "admin removal",
    });
  } catch (error) {
    console.error("Error deleting petition:", error);
    throw new Error("Could not delete this petition. Please try again.");
  }
  revalidatePath("/dashboard/petitions");
}

export async function savePetitionShare(petitionId: string): Promise<void> {
  await prisma.petitions.update({
    where: { id: petitionId },
    data: {
      shared: { increment: 1 },
    },
  });
}
