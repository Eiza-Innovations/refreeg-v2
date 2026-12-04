import type { Option } from "@/types/options";

export const proofMilestoneOptions = [
  { value: "general", label: "General update" },
  { value: "25", label: "25% milestone" },
  { value: "50", label: "50% milestone" },
  { value: "75", label: "75% milestone" },
  { value: "100", label: "100% milestone" },
] as const satisfies readonly Option[];

export const proofReceiptFieldOptions = [
  { value: "receiptTitle", label: "What is it?" },
  { value: "vendor", label: "Vendor" },
  { value: "receiptDate", label: "Date on receipt" },
  { value: "amount", label: "Amount (₦)" },
  { value: "invoiceNumber", label: "Invoice no." },
] as const satisfies readonly Option[];
