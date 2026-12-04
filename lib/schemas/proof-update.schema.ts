import { z } from "zod";
import {
  MAX_PROOF_FILES,
  MIN_PROOF_DESCRIPTION,
} from "@/lib/causes/proof-constants";

const optionalText = (max: number, label: string) =>
  z.string().trim().max(max, `Keep the ${label} under ${max} characters`);

/** Receipt details a creator types next to the upload; all optional. */
export const receiptDetailsSchema = z.object({
  receiptTitle: optionalText(80, "receipt name"),
  vendor: optionalText(120, "vendor"),
  receiptDate: z
    .string()
    .refine(
      (value) => value === "" || !Number.isNaN(Date.parse(value)),
      "Enter a valid date",
    )
    .refine(
      (value) => value === "" || Date.parse(value) <= Date.now(),
      "The receipt date can't be in the future",
    ),
  amount: z
    .string()
    .refine(
      (value) => value === "" || Number(value.replace(/,/g, "")) > 0,
      "Enter the amount on the receipt",
    ),
  invoiceNumber: optionalText(60, "invoice number"),
});

/** The whole fund-use update form. */
export const proofUpdateSchema = receiptDetailsSchema.extend({
  milestone: z.string(),
  description: z
    .string()
    .trim()
    .min(
      MIN_PROOF_DESCRIPTION,
      `Describe how the funds were used (at least ${MIN_PROOF_DESCRIPTION} characters)`,
    ),
  // z.custom, not z.instanceof: the server imports this file too.
  files: z
    .array(z.custom<File>())
    .min(1, "Attach at least one photo, video or document")
    .max(MAX_PROOF_FILES, `Maximum ${MAX_PROOF_FILES} files`),
});

export type ProofUpdateFormFields = z.infer<typeof proofUpdateSchema>;
export type ReceiptDetailsInput = z.infer<typeof receiptDetailsSchema>;
