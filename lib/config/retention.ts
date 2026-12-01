/**
 * Centralized Data Retention, Deletion & Moderation Policy Configuration.
 *
 * Single source of truth for legal retention windows, anonymization placeholders,
 * and moderation SLA commitments across backend APIs, web pages, and mobile endpoints.
 * Update values here when legal counsel adjusts retention periods.
 */
export const DATA_RETENTION_POLICY = {
  /**
   * Number of years anonymized financial transaction records (donations, pledges,
   * crypto settlements, wishlist gifts, petition signatures with an amount, and
   * audit logs) are retained for tax, accounting, and regulatory compliance after
   * an account is deleted or a record is soft-deleted. The personal fields on
   * these rows are anonymized on deletion; the anonymized rows are kept for this
   * window so historical totals do not change after the fact.
   */
  FINANCIAL_RECORDS_RETENTION_YEARS: 7,

  /**
   * Number of years soft-deleted petitions, campaigns and wishlists (and their
   * anonymized signatures / contributions / share / funnel rows) are retained in
   * anonymized form before the tombstoned rows are purged. Aligns with the
   * financial window because anonymized giving and signature rows are retained
   * alongside financial records. Aggregate daily metrics are kept indefinitely
   * (they contain no personal data — see the legitimate-interest assessment).
   */
  SOFT_DELETED_RECORD_RETENTION_YEARS: 7,

  /**
   * Number of months behavioural analytics events (campaign_funnel_events and
   * cause_shares) keep the fields that can re-identify a person or session
   * (session_id, user_id, reference). After this window those fields are nulled
   * by lib/analytics/anonymize-expired-events.ts; the rows themselves are kept so
   * aggregate drop-off and share counts stay stable. Proposed window, subject to
   * NDPA/DPO sign-off.
   */
  ANALYTICS_EVENT_RETENTION_MONTHS: 12,

  /**
   * Number of days server/security logs are retained before rotation.
   */
  SECURITY_LOGS_RETENTION_DAYS: 90,

  /**
   * Display name substituted on historical donations, pledges, signatures,
   * wishlist contributions and archived records when a user deletes their
   * account or a record is soft-deleted.
   */
  DELETED_ACCOUNT_DISPLAY_NAME: "Deleted User",

  /**
   * Domain used to generate unique, non-routable anonymized email placeholders
   * on historical records whose database schema requires a non-null email string.
   */
  DELETED_ACCOUNT_EMAIL_DOMAIN: "deleted.refreeg.com",

  /**
   * Maximum turnaround time (in hours) promised to users for reviewing reported
   * user-generated content (campaigns, comments, petitions, and profiles).
   */
  MODERATION_SLA_HOURS: 48,

  /**
   * Support email displayed in deletion and moderation notices.
   */
  SUPPORT_EMAIL: "support@refreeg.com",
} as const;

/**
 * Aggregate, non-personal metrics (the daily_platform_metrics table) are kept
 * indefinitely: they contain no personal data and form the platform's historical
 * KPI baseline. Declared separately because it is not a numeric "window" the
 * privacy schedule renders as "N years/months".
 */
export const AGGREGATE_METRICS_RETENTION =
  "indefinite (no personal data)" as const;

/**
 * Generates a deterministic or unique non-PII placeholder email for anonymized rows.
 */
export function buildAnonymizedEmail(idOrSuffix: string): string {
  const clean = idOrSuffix
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 32)
    .toLowerCase();
  return `deleted-${clean || Date.now()}@${DATA_RETENTION_POLICY.DELETED_ACCOUNT_EMAIL_DOMAIN}`;
}
