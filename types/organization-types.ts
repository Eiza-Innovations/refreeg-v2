export type OrganizationOnboardingSummary = {
  name: string;
  registrationNumber: string;
  purpose: string;
  csrBudget: number | null;
  inviteCount: number;
  verificationStatus: string;
  verificationSubmittedAt: string | null;
  ownerHandle: string;
};

export type OrganizationVerificationRow = CompanyDocKeys & {
  id: string;
  organizationName: string;
  registrationNumber: string;
  adminEmail: string;
  country: string;
  directorIdKeys: string[];
  submittedAt: string;
};

export type OrganizationBlock = {
  redirectPath: string;
  message: string;
};

export type OrganizationGate = {
  isOrganization: boolean;
  block: OrganizationBlock | null;
};

export type VerificationApprovalDialogProps = {
  submission: { organizationName: string } | null;
  isPending: boolean;
  error?: string;
  onClose: () => void;
  onConfirm: () => void;
};

export type VerificationRejectionDialogProps = Omit<
  VerificationApprovalDialogProps,
  "onConfirm"
> & { onConfirm: (note: string) => void };

export type OrganizationSubmission = {
  status: string;
  note: string | null;
  submittedAt: string;
};

export type UploadedVerificationDoc = { key: string; name: string };

export type VerificationStatusBannerProps = {
  verificationStatus: string;
  canSubmit: boolean;
  redirectTo: string;
};

export type OrganizationMailContent = {
  subject: string;
  heading: string;
  message: string;
  note?: string | null;
  ctaLabel: string;
  path: string;
};

export type VerificationFormProps = {
  verificationStatus: string;
  submission: OrganizationSubmission | null;
  canSubmit: boolean;
  redirectTo?: string;
};

export type VerificationDocField =
  | "registrationDoc"
  | "statusReportDoc"
  | "memartDoc"
  | "scumlDoc"
  | "tinDoc"
  | "addressProofDoc";

export type VerificationFormStore = Record<
  VerificationDocField,
  UploadedVerificationDoc | null
> & { directorDocs: UploadedVerificationDoc[] };

export type CompanyDocKeys = { registrationDocKey: string } & Record<
  Exclude<`${VerificationDocField}Key`, "registrationDocKey">,
  string | null
>;

export type DocUploaderProps = {
  label: string;
  description: string;
  docs: UploadedVerificationDoc[];
  multiple: boolean;
  isUploading: boolean;
  setIsUploading: (value: boolean) => void;
  onAdd: (doc: UploadedVerificationDoc) => void;
  onRemove: (key: string) => void;
  inputLabel: string;
};

export type CompanyDocOption = {
  field: VerificationDocField;
  shortLabel: string;
  label: string;
  description: string;
  required: boolean;
};
