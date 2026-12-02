"use client";

import { FieldError } from "@/components/ui/field-error";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { fieldClass } from "@/components/ui/field-styles";
import { useEmailListField } from "@/hooks/use-email-list-field";
import type { AudienceEmailListProps } from "@/types/email-audience-types";
import { Small } from "@/components/marketing/Typography";

/** A box for pasting email addresses, kept as a list of lowercase addresses. */
export function AudienceEmailList({
  id,
  label,
  emails,
  rows = 3,
  hint,
  error,
  onChange,
}: AudienceEmailListProps) {
  const field = useEmailListField(emails, onChange);

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Textarea
        id={id}
        rows={rows}
        className={fieldClass}
        value={field.text}
        placeholder="one@example.com, two@example.com"
        onChange={(event) => field.onTextChange(event.target.value)}
      />
      {hint && <Small className="block text-ink/60">{hint}</Small>}
      <FieldError message={error} />
    </div>
  );
}
