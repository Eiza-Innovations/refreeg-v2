import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { FieldError } from "@/components/ui/field-error";
import { Small } from "@/components/marketing/Typography";
import type { ProfileEditFieldProps } from "@/types/profile-types";

export function ProfileEditField({
  id,
  label,
  value,
  onChange,
  error,
  placeholder,
  help,
}: ProfileEditFieldProps) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-11 rounded-lg border-hairline bg-white text-ink focus-visible:border-azure focus-visible:ring-azure/30"
      />
      {help && <Small className="block leading-5 text-ink/50">{help}</Small>}
      <FieldError message={error} />
    </div>
  );
}
