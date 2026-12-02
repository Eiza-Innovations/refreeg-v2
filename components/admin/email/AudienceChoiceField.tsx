"use client";

import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  selectContentClass,
  selectItemClass,
  selectTriggerClass,
} from "@/components/ui/field-styles";
import type { AudienceChoiceProps } from "@/types/email-audience-types";

/** A labelled select in the new design, for one audience filter. */
export function AudienceChoiceField({
  id,
  label,
  value,
  options,
  onChange,
}: AudienceChoiceProps) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className={selectTriggerClass}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent className={selectContentClass}>
          {options.map((option) => (
            <SelectItem
              key={option.value}
              value={option.value}
              className={selectItemClass}
            >
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
