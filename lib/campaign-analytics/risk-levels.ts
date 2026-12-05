export const RISK_HIGH = 70;
export const RISK_MEDIUM = 40;

export const RISK_TAKE_DOWN = 80;

export const RISK_REVIEW = 50;
export const RISK_SIGNAL_COUNT = 11;
export const SLA_HOURS = 24;
export const BIG_GIFT_AMOUNT = 50_000;
export const AUDIT_TAKEN_DOWN = "campaign_taken_down";
export const AUDIT_FROZEN = "campaign_frozen";
export const AUDIT_CLEARED = "campaign_risk_cleared";

export const CONFIRMED_FRAUD_REASONS = [
  "fake_documents",
  "reused_media",
  "fake_beneficiary",
] as const;

const confirmedFraudReasonSet = new Set<string>(CONFIRMED_FRAUD_REASONS);

export function readAuditReason(metadata: unknown): string | null {
  if (typeof metadata !== "object" || metadata === null) return null;
  const reason = (metadata as { reason?: unknown }).reason;
  return typeof reason === "string" ? reason : null;
}

export function countConfirmedFraud(audits: { metadata: unknown }[]): number {
  return audits.reduce((total, row) => {
    const reason = readAuditReason(row.metadata);
    return reason != null && confirmedFraudReasonSet.has(reason)
      ? total + 1
      : total;
  }, 0);
}
