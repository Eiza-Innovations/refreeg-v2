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
import { defaultAudienceSpec } from "@/lib/email/audience-label";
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

const newBlock = (
  type: EmailBlockType,
  id = crypto.randomUUID(),
): EmailBlock => {
  switch (type) {
    case "heading":
    case "paragraph":
      return { id, type, text: "" };
    case "image":
      return { id, type, key: "", alt: "", href: "" };
    case "button":
      return { id, type, label: "", url: "" };
  }
};

const emptyForm = () => ({
  audience: defaultAudienceSpec(),
  title: "",
  // Fixed ids: this runs on the server too, and random ones would not match
  // the browser's, breaking hydration of each field's label and id.
  blocks: [
    newBlock("heading", "start-heading"),
    { ...newBlock("paragraph", "start-greeting"), text: "Hi {first_name}," },
  ] as EmailBlock[],
  sendLater: false,
  sendAt: "",
});

/** ISO time as the value a datetime-local input expects, in local time. */
const toLocalInput = (iso: string) => {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
};

/** Form state, block editing and submits for composing or editing an announcement. */
export function useAnnouncementForm({
  editingId,
  onDone,
}: AnnouncementFormOptions) {
  const [form, setForm] = useState(emptyForm);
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
    if (!editingId) return setForm(emptyForm());
    if (!announcement) return;
    setForm({
      audience: announcement.audience,
      title: announcement.title,
      blocks: announcement.blocks,
      sendLater: true,
      sendAt: toLocalInput(announcement.scheduledAt),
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
      setForm(emptyForm());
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
