import type { emailMergeTagOptions } from "@/lib/options/email-merge-tag.options";
import type { AudienceSpec } from "@/types/email-audience-types";

export type EmailTriggerItem = {
  key: string;
  label: string;
  audience: string;
  required: boolean;
  enabled: boolean;
};

export type AnnouncementStatus =
  "scheduled" | "sending" | "sent" | "failed" | "cancelled";

export type AnnouncementItem = {
  id: string;
  title: string;
  /** Base group; `audienceSpec` holds any filters and exclusions on top. */
  audience: string;
  audienceSpec: AudienceSpec;
  status: AnnouncementStatus;
  scheduledAt: string;
  completedAt: string | null;
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  failureReason: string | null;
};

export type AudienceReach = {
  count: number;
  max: number;
  /** Addresses in a "specific people" list that will not receive it. */
  unmatched: string[];
};

type HeadingBlock = { id: string; type: "heading"; text: string };
type ParagraphBlock = { id: string; type: "paragraph"; text: string };
/** `key` is an S3 key under uploads/emails/; the server builds the URL. */
export type ImageBlock = {
  id: string;
  type: "image";
  key: string;
  alt: string;
  href: string;
};
export type ButtonBlock = {
  id: string;
  type: "button";
  label: string;
  url: string;
};
export type EmailBlock =
  HeadingBlock | ParagraphBlock | ImageBlock | ButtonBlock;
export type EmailBlockType = EmailBlock["type"];

export type EmailMergeTag = (typeof emailMergeTagOptions)[number]["value"];

/** Per-recipient values for merge tags, keyed by tag name. */
export type MergeTagValues = Record<string, string>;

export type TemplateBlock =
  | { heading: string }
  | { lines: string[] }
  | { image: { src: string; alt: string; href: string | null } }
  | { button: { label: string; url: string } };

export type AnnouncementDetail = {
  id: string;
  audience: AudienceSpec;
  title: string;
  blocks: EmailBlock[];
  scheduledAt: string;
  status: AnnouncementStatus;
};

export type AnnouncementFormOptions = {
  /** Id of a scheduled announcement being edited, or null for a new one. */
  editingId: string | null;
  /** Called after a successful send, schedule or save. */
  onDone: () => void;
};

export type BlockFieldProps<B extends EmailBlock> = {
  block: B;
  index: number;
  errors: Partial<Record<string, string>>;
  onChange: (patch: Partial<B>) => void;
};

export type TaggedTextFieldProps = {
  id: string;
  label: string;
  value: string;
  maxLength: number;
  multiline?: boolean;
  error?: string;
  onChange: (value: string) => void;
};

export type BlockListProps = {
  blocks: EmailBlock[];
  errors: Partial<Record<string, string>>;
  onAdd: (type: EmailBlockType) => void;
  onUpdate: (index: number, patch: Partial<EmailBlock>) => void;
  onMove: (index: number, by: -1 | 1) => void;
  onRemove: (index: number) => void;
};

export type ComposeAnnouncementProps = {
  editingId: string | null;
  onDone: () => void;
  onStopEditing: () => void;
};

export type AnnouncementRowActions = {
  onEdit: (id: string) => void;
  onCancel: (item: AnnouncementItem) => void;
};

export type CancelAnnouncementDialogProps = {
  announcement: AnnouncementItem | null;
  onClose: () => void;
};

export type AnnouncementPreviewProps = {
  title: string;
  blocks: EmailBlock[];
  recentlySent: AnnouncementItem[];
};

export type AnnouncementHistoryProps = { onEdit: (id: string) => void };

/** What an announcement says, before it is personalised for a recipient. */
export type AnnouncementContent = { title: string; blocks: EmailBlock[] };

export type EmailTriggersResult =
  | { success: true; data: EmailTriggerItem[] }
  | { success: false; error: string };

export type AnnouncementPreviewInput = { title: string; blocks: EmailBlock[] };

export type SendTimingFieldProps = {
  sendLater: boolean;
  sendAt: string;
  error?: string;
  onModeChange: (sendLater: boolean) => void;
  onTimeChange: (sendAt: string) => void;
};

export type ConfirmSendDialogProps = {
  open: boolean;
  reach: number | null;
  audienceLabel: string;
  /** Formatted time, or null to send right away. */
  scheduledFor: string | null;
  pending: boolean;
  onConfirm: () => void;
  onClose: () => void;
};

export type EmailTriggerEvent = {
  key: string;
  label: string;
  audience: string;
  /** Required events always send and cannot be switched off. */
  required: boolean;
  /** services/templates names this switch controls. Required events list none. */
  templates: readonly string[];
};

export type TriggerColumnsOptions = {
  pendingKey: string | null;
  onToggle: (key: string, enabled: boolean) => void;
};

/** What a mail send reports back; `error` is only set on failure. */
export type SendResult = { success: boolean; error?: unknown };
