import type { SignatureStatus } from "./common-types";

export interface Signature {
  id: string;
  petition_id: string;
  user_id: string | null;
  amount: number;
  name: string;
  email: string;
  message: string | null;
  is_anonymous: boolean;
  status: SignatureStatus;
  receipt_url: string | null;
  created_at: string;
}

/** What the public petition page may know about a signature. */
export type PublicSignature = Pick<
  Signature,
  | "id"
  | "user_id"
  | "amount"
  | "name"
  | "message"
  | "is_anonymous"
  | "created_at"
>;

export interface SignersListProps {
  signers: PublicSignature[];
  petitionTitle: string;
  goal: number;
}
