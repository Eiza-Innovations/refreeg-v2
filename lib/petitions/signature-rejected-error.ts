/** A refusal whose message is safe to show the signer. */
export class SignatureRejectedError extends Error {
  constructor(
    message: string,
    readonly status: 403 | 409,
  ) {
    super(message);
    this.name = "SignatureRejectedError";
  }
}
