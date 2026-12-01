"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CalloutBanner } from "@/components/ui/callout-banner";
import { Card, CardContent } from "@/components/ui/card";
import { FieldError } from "@/components/ui/field-error";
import { AnnouncementPreview } from "@/components/admin/email/AnnouncementPreview";
import { AudienceField } from "@/components/admin/email/AudienceField";
import { BlockList } from "@/components/admin/email/BlockList";
import { SendTimingField } from "@/components/admin/email/SendTimingField";
import { TaggedTextField } from "@/components/admin/email/TaggedTextField";
import { ConfirmSendDialog } from "@/components/admin/email/confirm-send-dialog";
import { useAnnouncementForm } from "@/hooks/use-announcement-form";
import { useAnnouncements, useAudienceReach } from "@/hooks/use-email-admin";
import { usedMergeTags } from "@/lib/email/announcement-content";
import { formatDateTime } from "@/lib/format-date";
import { describeAudience } from "@/lib/email/audience-label";
import {
  emailMergeTagOptions,
  mergeTagAudiences,
  type EmailMergeTag,
} from "@/lib/options/email-merge-tag.options";
import { TITLE_MAX } from "@/lib/schemas/email-announcement.schema";
import type { ComposeAnnouncementProps } from "@/types/email-types";
import { Heading } from "@/components/marketing/Typography";

/** Labels of used tags that are mostly empty for the chosen audience. */
const mismatchedTags = (tags: Set<string>, audience: string) =>
  emailMergeTagOptions
    .filter((option) => {
      const audiences = mergeTagAudiences[option.value as EmailMergeTag];
      return (
        tags.has(option.value) && audiences && !audiences.includes(audience)
      );
    })
    .map((option) => option.label);

export function ComposeAnnouncement({
  editingId,
  onDone,
  onStopEditing,
}: ComposeAnnouncementProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const {
    form,
    errors,
    submitError,
    setForm,
    setFormFields,
    setAudience,
    blockActions,
    check,
    sendMutation,
    testMutation,
  } = useAnnouncementForm({ editingId, onDone });
  const {
    count: reach,
    max,
    error: reachError,
  } = useAudienceReach(form.audience);
  const { announcements } = useAnnouncements();

  const audienceLabel = describeAudience(form.audience);
  const scheduledFor =
    form.sendLater && form.sendAt ? formatDateTime(form.sendAt) : null;
  const overCap = reach !== null && max !== null && reach > max;
  const warnings = mismatchedTags(
    usedMergeTags(form.title, form.blocks),
    form.audience.base,
  );

  const handleSend = () => {
    if (!check() || sendMutation.isPending || overCap) return;
    setConfirmOpen(true);
  };

  const handleTest = () => {
    if (!check() || testMutation.isPending) return;
    testMutation.mutate();
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Card variant="surface">
        <CardContent className="space-y-5 p-6">
          <div className="flex items-center justify-between gap-3">
            <Heading as="h2" size="subsection" className="text-xl md:text-2xl">
              {editingId ? "Edit scheduled announcement" : "New announcement"}
            </Heading>
            {editingId && (
              <Button variant="surface" size="sm" onClick={onStopEditing}>
                Stop editing
              </Button>
            )}
          </div>

          <AudienceField
            spec={form.audience}
            reach={reach}
            error={reachError}
            errors={errors}
            onChange={setAudience}
          />
          {overCap && (
            <CalloutBanner
              variant="rust"
              title={`This audience is over the limit of ${max.toLocaleString()} people per announcement`}
              description="Pick a smaller audience."
            />
          )}

          <TaggedTextField
            id="announcement-title"
            label="Subject"
            value={form.title}
            maxLength={TITLE_MAX}
            error={errors.title}
            onChange={(title) => setFormFields("title", title)}
          />

          <BlockList
            blocks={form.blocks}
            errors={errors}
            onAdd={blockActions.add}
            onUpdate={blockActions.update}
            onMove={blockActions.move}
            onRemove={blockActions.remove}
          />

          {warnings.length > 0 && (
            <CalloutBanner
              variant="neutral"
              title={`Most of this audience will see an empty value for: ${warnings.join(", ")}`}
              description="Those tags show ₦0, 0 or “not yet” for people without that activity."
            />
          )}

          <SendTimingField
            sendLater={form.sendLater}
            sendAt={form.sendAt}
            error={errors.sendAt}
            onModeChange={(sendLater) =>
              setForm((current) => ({ ...current, sendLater, sendAt: "" }))
            }
            onTimeChange={(sendAt) => setFormFields("sendAt", sendAt)}
          />

          <FieldError message={submitError ?? undefined} />

          <div className="flex justify-end gap-3">
            <Button
              variant="surface"
              onClick={handleTest}
              disabled={testMutation.isPending}
            >
              {testMutation.isPending ? "Sending test…" : "Send test to me"}
            </Button>
            <Button
              variant="ink"
              onClick={handleSend}
              disabled={sendMutation.isPending || overCap}
            >
              {form.sendLater
                ? editingId
                  ? "Save schedule"
                  : "Schedule"
                : "Send now"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <AnnouncementPreview
        title={form.title}
        blocks={form.blocks}
        recentlySent={announcements
          .filter((a) => a.status === "sent")
          .slice(0, 3)}
      />

      <ConfirmSendDialog
        open={confirmOpen}
        reach={reach}
        audienceLabel={audienceLabel}
        scheduledFor={scheduledFor}
        pending={sendMutation.isPending}
        onConfirm={() =>
          sendMutation.mutate(undefined, {
            onSettled: () => setConfirmOpen(false),
          })
        }
        onClose={() => setConfirmOpen(false)}
      />
    </div>
  );
}
