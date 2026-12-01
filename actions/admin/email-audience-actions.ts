"use server";

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireAdminOrManager } from "@/lib/auth/admin-auth";
import { actionErrorMessage } from "@/lib/api/action-error";
import {
  audienceSpecSchema,
  savedAudienceSchema,
  type SavedAudienceInput,
} from "@/lib/schemas/email-audience.schema";
import { isUuid } from "@/lib/uuid";
import type { SavedAudience } from "@/types/email-audience-types";

const SAVED_LIMIT = 200;

export async function getSavedAudiences(): Promise<
  { success: true; data: SavedAudience[] } | { success: false; error: string }
> {
  try {
    await requireAdminOrManager();
    const rows = await prisma.emailAudienceSegment.findMany({
      orderBy: { name: "asc" },
      take: SAVED_LIMIT,
      select: { id: true, name: true, spec: true, created_at: true },
    });
    // A saved spec that no longer validates (a rule was retired) is hidden
    // rather than breaking the whole list.
    const data = rows.flatMap((row) => {
      const spec = audienceSpecSchema.safeParse(row.spec);
      return spec.success
        ? [
            {
              id: row.id,
              name: row.name,
              spec: spec.data,
              createdAt: row.created_at.toISOString(),
            },
          ]
        : [];
    });
    return { success: true, data };
  } catch (error) {
    return { success: false, error: actionErrorMessage(error) };
  }
}

export async function saveAudience(input: SavedAudienceInput) {
  try {
    const admin = await requireAdmin();
    const parsed = savedAudienceSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0].message };
    }
    const saved = await prisma.emailAudienceSegment.create({
      data: {
        name: parsed.data.name,
        spec: parsed.data.spec,
        created_by: admin.id,
      },
      select: { id: true },
    });
    await prisma.logs.create({
      data: { action: `email-audience:${saved.id}`, admin_id: admin.id },
    });
    return { success: true, data: { id: saved.id } };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return {
        success: false,
        error: "An audience with that name already exists",
      };
    }
    return { success: false, error: actionErrorMessage(error) };
  }
}

export async function deleteSavedAudience(id: string) {
  try {
    const admin = await requireAdmin();
    if (!isUuid(id)) return { success: false, error: "Unknown audience" };
    const result = await prisma.emailAudienceSegment.deleteMany({
      where: { id },
    });
    if (result.count !== 1) {
      return { success: false, error: "That audience was already removed" };
    }
    await prisma.logs.create({
      data: { action: `email-audience-delete:${id}`, admin_id: admin.id },
    });
    return { success: true };
  } catch (error) {
    return { success: false, error: actionErrorMessage(error) };
  }
}
