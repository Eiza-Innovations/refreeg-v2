import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fieldClass } from "@/components/ui/field-styles";
import {
  BUTTON_LABEL_MAX,
  URL_MAX,
} from "@/lib/schemas/email-announcement.schema";
import { blockErrorKey, blockFieldId } from "@/lib/email/block-field";
import type { BlockFieldProps, ButtonBlock } from "@/types/email-types";

export function ButtonBlockField({
  block,
  index,
  errors,
  onChange,
}: BlockFieldProps<ButtonBlock>) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor={blockFieldId(block.id, "label")}>Button text</Label>
        <Input
          className={fieldClass}
          id={blockFieldId(block.id, "label")}
          value={block.label}
          maxLength={BUTTON_LABEL_MAX}
          placeholder="Start a campaign"
          onChange={(event) => onChange({ label: event.target.value })}
        />
        <FieldError message={errors[blockErrorKey(index, "label")]} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={blockFieldId(block.id, "url")}>Opens</Label>
        <Input
          className={fieldClass}
          id={blockFieldId(block.id, "url")}
          value={block.url}
          maxLength={URL_MAX}
          placeholder="https://… or /causes"
          onChange={(event) => onChange({ url: event.target.value })}
        />
        <FieldError message={errors[blockErrorKey(index, "url")]} />
      </div>
    </div>
  );
}
