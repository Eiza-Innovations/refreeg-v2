import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fieldClass } from "@/components/ui/field-styles";
import type { AudienceInputFieldProps } from "@/types/email-audience-types";

/** A labelled input in the new design, with its error underneath. */
export function AudienceInputField({
  id,
  label,
  error,
  ...inputProps
}: AudienceInputFieldProps) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} className={fieldClass} {...inputProps} />
      <FieldError message={error} />
    </div>
  );
}
