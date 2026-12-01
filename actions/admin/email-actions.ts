"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireAdminOrManager } from "@/lib/auth/admin-auth";
import { actionErrorMessage } from "@/lib/api/action-error";
import { EMAIL_ADMIN_PATH } from "@/lib/email/admin-path";
import { clearTriggerCache } from "@/lib/email/triggers";
import { emailTriggerEvents } from "@/lib/options/email-trigger.options";
import type { EmailTriggersResult } from "@/types/email-types";

export async function getEmailTriggers(): Promise<EmailTriggersResult> {
  try {
    await requireAdminOrManager();
    const off = await prisma.emailTrigger.findMany({
      where: { enabled: false },
      select: { event_key: true },
    });
    const disabled = new Set(off.map((row) => row.event_key));
    return {
      success: true,
      data: emailTriggerEvents.map((event) => ({
        key: event.key,
        label: event.label,
        audience: event.audience,
        required: event.required,
        enabled: event.required || !disabled.has(event.key),
      })),
    };
  } catch (error) {
    return { success: false, error: actionErrorMessage(error) };
  }
}

export async function setEmailTrigger(key: string, enabled: boolean) {
  try {
    const admin = await requireAdmin();
    const event = emailTriggerEvents.find((e) => e.key === key);
    if (!event) return { success: false, error: "Unknown notification event" };
    if (event.required) {
      return {
        success: false,
        error: "This notification is required and cannot be switched off",
      };
    }
    await prisma.emailTrigger.upsert({
      where: { event_key: key },
      create: { event_key: key, enabled, updated_by: admin.id },
      update: { enabled, updated_by: admin.id },
    });
    await prisma.logs.create({
      data: {
        action: `email-trigger:${key}:${enabled ? "on" : "off"}`,
        admin_id: admin.id,
      },
    });
    clearTriggerCache();
    revalidatePath(EMAIL_ADMIN_PATH);
    return { success: true };
  } catch (error) {
    return { success: false, error: actionErrorMessage(error) };
  }
}
