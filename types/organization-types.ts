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

export type OrganizationVerificationRow = {
  id: string;
  organizationName: string;
  registrationNumber: string;
  adminEmail: string;
  country: string;
  registrationDocKey: string;
  statusReportDocKey: string | null;
  memartDocKey: string | null;
  scumlDocKey: string | null;
  tinDocKey: string | null;
  addressProofDocKey: string | null;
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
  onClose: () => void;
  onConfirm: () => void;
};

export type VerificationRejectionDialogProps = {
  submission: { organizationName: string } | null;
  onClose: () => void;
  onConfirm: (note: string) => void;
};

export type UploadedVerificationDoc = { key: string; name: string };

export type VerificationFormProps = {
  verificationStatus: string;
  submission: {
    status: string;
    note: string | null;
    submittedAt: string;
  } | null;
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

export type CompanyDocOption = {
  field: VerificationDocField;
  errorKey?: "registrationDocKey" | "statusReportDocKey";
  label: string;
  description: string;
  required?: boolean;
};
