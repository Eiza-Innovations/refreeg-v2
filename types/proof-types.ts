import type {
  ProofUpdateFormFields,
  ReceiptDetailsInput,
} from "@/lib/schemas/proof-update.schema";

export type ProofMediaEntry = {
  type: "image" | "video" | "document";
  url: string;
  name: string;
};

export type ProofUpdate = {
  id: string;
  milestone: number | null;
  created_at: string | Date;
  description: string;
  media: unknown;
};

export type OpenProofRequirement = {
  cause_id: string;
  milestone: number;
  status: string;
  deadline: Date;
  cause: { title: string; compliance_paused: boolean };
  needInfo?: { reason: string | null; message: string | null } | null;
};

export type CreateProofUpdateInput = {
  causeId: string;
  userId: string;
  milestone: number | null;
  description: string;
  media: ProofMediaEntry[];
  receiptTitle?: string | null;
  vendor?: string | null;
  receiptDate?: string | null;
  amount?: string | null;
  invoiceNumber?: string | null;
};

export type ProofUploadDialogProps = {
  causeId: string;
  causeTitle: string;
  /** Milestones still awaiting proof, most urgent first. */
  pendingMilestones?: number[];
  trigger?: React.ReactNode;
};

export type ProofReceiptFieldsProps = {
  form: ProofUpdateFormFields;
  errors: Partial<Record<keyof ProofUpdateFormFields, string>>;
  onChange: (key: keyof ReceiptDetailsInput, value: string) => void;
};

export type ProofFilesFieldProps = {
  files: File[];
  error?: string;
  onPick: (files: File[]) => void;
  onRemove: (index: number) => void;
};

export type ProofFilePreviewProps = {
  file: File;
  url?: string;
  onRemove: () => void;
};

export type ProofTimelineProps = {
  updates: ProofUpdate[];
  /** The owner's post button; also keeps the section visible when empty. */
  action?: React.ReactNode;
};

export type ProofRequirementCalloutProps = {
  causeId: string;
  requirements: OpenProofRequirement[];
};

export type ProofComplianceBannerProps = { userId: string };
