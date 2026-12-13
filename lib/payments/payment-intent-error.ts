/** Our own database failed, so the payment provider is not to blame. */
export class PaymentIntentError extends Error {
  constructor(cause: unknown) {
    super("Could not start your payment. Please try again.", { cause });
    this.name = "PaymentIntentError";
  }
}
