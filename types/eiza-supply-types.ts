import type { Prisma } from "@prisma/client";
import type { prisma } from "@/lib/prisma";
import type { Option } from "@/types/options";

export type EizaSupplyAction = "mint" | "burn";
export type EizaSupplyStatus = "pending" | "approved" | "rejected";

export type EizaSupplyTotals = {
  totalSupply: number;
  inCirculation: number;
  burnedToDate: number;
};

export type EizaSupplyOverview = EizaSupplyTotals & {
  cap: number;
  holders: number;
  treasury: number;
};

export type EizaSupplyChange = {
  id: string;
  action: EizaSupplyAction;
  amount: number;
  reason: string;
  status: EizaSupplyStatus;
  requestedBy: string;
  approver: string;
  approverId: string;
  createdAt: string;
};

export type EizaSupplyApprover = { id: string; name: string };

export type EizaSupplySnapshot = {
  overview: EizaSupplyOverview;
  changes: EizaSupplyChange[];
  approvers: EizaSupplyApprover[];
  viewerId: string;
  canAct: boolean;
};

export type EizaSupplyUser = { fullName: string | null };

/** What the server returns; the hook turns it into the snapshot. */
export type EizaSupplyRecords = Pick<
  EizaSupplySnapshot,
  "overview" | "viewerId" | "canAct"
> & {
  changes: (Omit<EizaSupplyChange, "requestedBy" | "approver" | "createdAt"> & {
    createdAt: Date;
    requestedBy: EizaSupplyUser;
    approver: EizaSupplyUser;
  })[];
  approvers: (EizaSupplyUser & { id: string; email: string | null })[];
};

export type EizaSupplyResult =
  | { success: true; data: EizaSupplyRecords }
  | { success: false; error: string };

export type EizaActionResult = { success: boolean; error?: string };

export type EizaSupplyPreview = {
  totalNow: number;
  totalAfter: number;
  remainingUnderCap: number;
  error: string | null;
};

export type RequestSupplyDialogProps = {
  action: EizaSupplyAction;
  snapshot: EizaSupplySnapshot;
};

export type SupplyRequestDecisionProps = {
  change: EizaSupplyChange;
};

export type SupplyApprovalBannerProps = {
  change: EizaSupplyChange;
  overview: EizaSupplyOverview;
};

export type SupplyOptionSelectProps = {
  id: string;
  label: string;
  placeholder?: string;
  value: string;
  options: readonly Option[];
  error?: string;
  onChange: (value: string) => void;
};

export type SupplyAmountInputProps = {
  value: string;
  error?: string;
  onChange: (value: string) => void;
};

export type SupplyCodeFieldProps = {
  id: string;
  value: string;
  error?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
};

export type EizaSupplyDb = Prisma.TransactionClient | typeof prisma;

export type AdminActionCodeEmail = {
  email: string;
  userName: string;
  code: string;
};

export type EizaSupplyRequestedEmail = {
  email: string;
  userName: string;
  requesterName: string;
  action: string;
  amount: string;
  reason: string;
  totalAfter: string;
};
