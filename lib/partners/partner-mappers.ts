import type {
  PartnerAccount,
  PartnerCreditRequest,
  PartnerCreditTransaction,
} from "@prisma/client";
import { toNum } from "@/lib/partners/partner-utils";
import type {
  PartnerAccountSummary,
  PartnerCreditRequestItem,
  PartnerCreditRequestKind,
  PartnerCreditRequestStatus,
  PartnerCreditTransactionItem,
  PartnerCreditTransactionType,
  PartnerStatus,
} from "@/types/partner-credit-types";

export function toPartnerSummary(row: PartnerAccount): PartnerAccountSummary {
  const issued = toNum(row.creditsIssued);
  const used = toNum(row.creditsUsed);
  const available = Math.max(0, Math.round((issued - used) * 100) / 100);
  const utilizationPct =
    issued > 0 ? Math.min(100, Math.round((used / issued) * 100)) : 0;

  return {
    id: row.id,
    name: row.name,
    contactEmail: row.contactEmail,
    status: row.status as PartnerStatus,
    creditsIssued: issued,
    creditsUsed: used,
    creditsAvailable: available,
    utilizationPct,
    expiresAt: row.expiresAt.toISOString(),
    isExpired: row.expiresAt.getTime() < Date.now(),
    eligibleCategories: row.eligibleCategories,
    rulesNote: row.rulesNote,
    maxPerCampaign:
      row.maxPerCampaign != null ? toNum(row.maxPerCampaign) : null,
    employeeMatchingEnabled: row.employeeMatchingEnabled,
    matchingRatio: row.matchingRatio || "1:1",
    reconciliationRef: row.reconciliationRef,
    partnerSince: row.partnerSince ? row.partnerSince.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toRequestItem(
  request: PartnerCreditRequest,
  partner: Pick<PartnerAccount, "name" | "contactEmail">,
  requesterName: string,
): PartnerCreditRequestItem {
  return {
    id: request.id,
    partnerId: request.partnerId,
    partnerName: partner.name,
    partnerEmail: partner.contactEmail,
    kind: request.kind as PartnerCreditRequestKind,
    amount: toNum(request.amount),
    reconciliationRef: request.reconciliationRef,
    note: request.note,
    status: request.status as PartnerCreditRequestStatus,
    requestedById: request.requestedById,
    requesterName,
    createdAt: request.createdAt.toISOString(),
  };
}

export function toTransactionItem(
  entry: PartnerCreditTransaction,
): PartnerCreditTransactionItem {
  return {
    id: entry.id,
    type: entry.type as PartnerCreditTransactionType,
    amount: toNum(entry.amount),
    causeId: entry.causeId,
    causeTitle: entry.causeTitle,
    showAsSupporter: entry.showAsSupporter,
    note: entry.note,
    createdAt: entry.createdAt.toISOString(),
  };
}
