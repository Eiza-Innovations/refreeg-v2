import { P, Span } from "@/components/marketing/Typography";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { proofReceiptFieldOptions } from "@/lib/options/proof-update.options";
import type { ProofReceiptFieldsProps } from "@/types/proof-types";

const placeholders = {
  receiptTitle: "Pharmacy invoice",
  vendor: "Dala Pharmacy Ltd",
  receiptDate: "",
  amount: "120,000",
  invoiceNumber: "DP-00412",
};

export function ProofReceiptFields({
  form,
  errors,
  onChange,
}: ProofReceiptFieldsProps) {
  return (
    <div className="space-y-3 rounded-xl border border-hairline p-3">
      <P className="text-sm font-medium text-ink md:text-sm">
        Receipt details{" "}
        <Span className="font-normal text-ink/50">
          (optional, helps our team verify faster)
        </Span>
      </P>
      <div className="grid gap-3 sm:grid-cols-2">
        {proofReceiptFieldOptions.map(({ value: key, label }) => (
          <div key={key} className="space-y-1">
            <Label htmlFor={`proof-${key}`} className="text-xs">
              {label}
            </Label>
            <Input
              id={`proof-${key}`}
              type={key === "receiptDate" ? "date" : "text"}
              inputMode={key === "amount" ? "decimal" : undefined}
              value={form[key]}
              placeholder={placeholders[key]}
              onChange={(e) => onChange(key, e.target.value)}
            />
            <FieldError message={errors[key]} />
          </div>
        ))}
      </div>
    </div>
  );
}
