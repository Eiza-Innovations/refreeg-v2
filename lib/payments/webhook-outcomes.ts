/**
 * Webhook response policy shared by the Paystack and Flutterwave handlers:
 * a charge that can never be recorded is terminal and gets a 200 so the
 * provider stops retrying; anything else (thrown errors, unknown reasons,
 * transient outages) gets a 500 so the provider redelivers. Recording is
 * idempotent by reference, so redelivery is safe.
 */
const TERMINAL_REASONS = new Set([
  // The provider itself says the charge is not payable.
  "not_success",
  "not_successful",
  "amount_mismatch",
  "reference_mismatch",
  "currency_mismatch",
  // Broken metadata can never be repaired by a retry.
  "missing_cause_id",
  "missing_target_id",
]);

export function isTerminalChargeFailure(reason: string | undefined): boolean {
  return typeof reason === "string" && TERMINAL_REASONS.has(reason);
}

export function webhookStatusForCharge(reason: string | undefined): 200 | 500 {
  return isTerminalChargeFailure(reason) ? 200 : 500;
}
