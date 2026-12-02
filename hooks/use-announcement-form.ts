"use client";

import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  createAnnouncement,
  updateAnnouncement,
} from "@/actions/admin/email-announcement-actions";
import { sendTestAnnouncement } from "@/actions/admin/email-announcement-preview-actions";
import { ANNOUNCEMENTS_KEY, useAnnouncement } from "@/hooks/use-email-admin";
import { useToast } from "@/hooks/use-toast";
import { useValidator } from "@/hooks/use-validator";
import { emptyAnnouncementForm } from "@/lib/email/announcement-form";
import { newBlock } from "@/lib/email/block-field";
import { toDateTimeLocalValue } from "@/lib/format-date";
import {
  announcementErrors,
  announcementSchema,
} from "@/lib/schemas/email-announcement.schema";
import type { AudienceSpec } from "@/types/email-audience-types";
import type {
  AnnouncementFormOptions,
  EmailBlock,
  EmailBlockType,
} from "@/types/email-types";

/** Form state, block editing and submits for composing or editing an announcement. */
export function useAnnouncementForm({
  editingId,
  onDone,
}: AnnouncementFormOptions) {
  const [form, setForm] = useState(emptyAnnouncementForm);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const { errors, validate, setErrors, clearError } = useValidator({
    store: form,
    schema: announcementSchema,
    mapErrors: announcementErrors,
  });
  const { announcement } = useAnnouncement(editingId);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  useEffect(() => {
    setErrors({});
    setSubmitError(null);
    if (!editingId) return setForm(emptyAnnouncementForm());
    if (!announcement) return;
    setForm({
      audience: announcement.audience,
      title: announcement.title,
      blocks: announcement.blocks,
      sendLater: true,
      sendAt: toDateTimeLocalValue(announcement.scheduledAt),
    });
  }, [editingId, announcement, setErrors]);

  const setFormFields = <K extends keyof typeof form>(
    key: K,
    value: (typeof form)[K],
  ) => {
    setForm((current) => ({ ...current, [key]: value }));
    clearError(key);
  };

  const setAudience = (audience: AudienceSpec) => {
    setForm((current) => ({ ...current, audience }));
    setErrors((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([key]) => !key.startsWith("audience")),
      ),
    );
  };

  const setBlocks = (change: (blocks: EmailBlock[]) => EmailBlock[]) => {
    setForm((current) => ({ ...current, blocks: change(current.blocks) }));
    // Indexes shift when blocks move, so stale block errors would point at the wrong one.
    setErrors({});
  };

  const blockActions = {
    add: (type: EmailBlockType) =>
      setBlocks((blocks) => [...blocks, newBlock(type)]),
    update: (index: number, patch: Partial<EmailBlock>) =>
      setBlocks((blocks) =>
        blocks.map((block, i) =>
          i === index ? ({ ...block, ...patch } as EmailBlock) : block,
        ),
      ),
    move: (index: number, by: -1 | 1) =>
      setBlocks((blocks) => {
        const next = [...blocks];
        const [moved] = next.splice(index, 1);
        next.splice(index + by, 0, moved);
        return next;
      }),
    remove: (index: number) =>
      setBlocks((blocks) => blocks.filter((_, i) => i !== index)),
  };

  const payload = () => ({
    ...form,
    sendAt: form.sendLater ? new Date(form.sendAt).toISOString() : "",
  });

  const sendMutation = useMutation({
    mutationFn: () =>
      editingId
        ? updateAnnouncement(editingId, payload())
        : createAnnouncement(payload()),
    onSuccess: ({ success, error }) => {
      if (!success) {
        setSubmitError(error ?? null);
        return;
      }
      toast({
        title: form.sendLater
          ? "Announcement scheduled"
          : "Announcement is sending",
        description: "Follow its progress on the History tab.",
      });
      setForm(emptyAnnouncementForm());
      queryClient.invalidateQueries({ queryKey: ANNOUNCEMENTS_KEY });
      onDone();
    },
    onError: (error) => setSubmitError(error.message),
  });

  const testMutation = useMutation({
    mutationFn: () => sendTestAnnouncement(form),
    onSuccess: ({ success, error, data }) =>
      toast(
        success
          ? { title: `Test sent to ${data?.email}` }
          : { title: error, variant: "destructive" },
      ),
    onError: (error) => toast({ title: error.message, variant: "destructive" }),
  });

  /** Validates first; returns false when the form has errors. */
  const check = () => {
    setSubmitError(null);
    return validate();
  };

  return {
    form,
    errors: errors as Partial<Record<string, string>>,
    submitError,
    setForm,
    setFormFields,
    setAudience,
    blockActions,
    check,
    sendMutation,
    testMutation,
  };
}
