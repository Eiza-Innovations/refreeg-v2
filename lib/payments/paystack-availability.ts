/**
 * One place that decides "is Paystack available?" for the whole app.
 *
 * Paystack and Flutterwave run side by side and both are always shown. This
 * module only decides whether Paystack is down, so the UI can steer givers to
 * Flutterwave and the server can refuse Paystack charges. Two things can make
 * Paystack unavailable:
 *
 * 1. The manual kill switch: set PAYSTACK_DISABLED=true (or 1/yes) in Vercel
 *    (production and preview deployments) to stop offering Paystack at all.
 * 2. The reactive circuit breaker: three consecutive provider-side failures
 *    (timeouts, network errors, 5xx from Paystack) open the circuit for five
 *    minutes. It is in-memory and therefore per serverless instance — a
 *    best-effort guard, not a global one; the env switch is the global one.
 *
 * User and business errors (invalid amount, fully funded item, validation,
 * auth) never touch the breaker and never trigger the fallback.
 */

const FAILURE_THRESHOLD = 3;
const COOLDOWN_MS = 5 * 60 * 1000;

type CircuitState = { failures: number; openedAt: number | null };

// globalThis keeps the state stable across dev-time module reloads; on
// serverless each instance starts cold, which is the desired default.
const globalCircuit = globalThis as {
  __paystackCircuit?: CircuitState;
};
const circuit: CircuitState = (globalCircuit.__paystackCircuit ??= {
  failures: 0,
  openedAt: null,
});

export function isPaystackForceDisabled(): boolean {
  const flag = process.env.PAYSTACK_DISABLED;
  return flag === "1" || flag === "true" || flag === "yes";
}

export function isPaystackCircuitOpen(): boolean {
  if (circuit.openedAt === null) return false;
  if (Date.now() - circuit.openedAt >= COOLDOWN_MS) {
    // Half-open: allow one attempt through. A success closes the breaker
    // (recordPaystackSuccess); a single failure re-opens it immediately.
    circuit.openedAt = null;
    circuit.failures = FAILURE_THRESHOLD - 1;
    return false;
  }
  return true;
}

export function recordPaystackFailure(): void {
  circuit.failures += 1;
  if (circuit.failures >= FAILURE_THRESHOLD && circuit.openedAt === null) {
    circuit.openedAt = Date.now();
  }
}

export function recordPaystackSuccess(): void {
  circuit.failures = 0;
  circuit.openedAt = null;
}

export function isPaystackAvailable(): boolean {
  return !isPaystackForceDisabled() && !isPaystackCircuitOpen();
}

export function isFlutterwaveConfigured(): boolean {
  return Boolean(process.env.FLUTTERWAVE_SECRET_KEY);
}

/** Ops/test escape hatch: close the breaker without waiting out the cooldown. */
export function resetPaystackCircuit(): void {
  circuit.failures = 0;
  circuit.openedAt = null;
}
