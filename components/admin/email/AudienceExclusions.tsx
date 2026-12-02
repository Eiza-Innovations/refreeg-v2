"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { FieldError } from "@/components/ui/field-error";
import { Label } from "@/components/ui/label";
import { checkboxClass } from "@/components/ui/field-styles";
import { AudienceEmailList } from "@/components/admin/email/AudienceEmailList";
import { errorUnder } from "@/lib/email/form-errors";
import { emailAudienceOptions } from "@/lib/options/email-audience.options";
import type {
  AudiencePanelProps,
  EmailAudience,
} from "@/types/email-audience-types";

export function AudienceExclusions({
  spec,
  errors,
  onChange,
}: AudiencePanelProps) {
  const toggleGroup = (group: EmailAudience) =>
    onChange({
      ...spec,
      excludeGroups: spec.excludeGroups.includes(group)
        ? spec.excludeGroups.filter((value) => value !== group)
        : [...spec.excludeGroups, group],
    });

  // Everyone, a hand-picked list, or the group you started from make no sense to leave out.
  const choices = emailAudienceOptions.filter(
    (option) =>
      option.value !== "all_users" &&
      option.value !== "specific_people" &&
      option.value !== spec.base,
  );

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Leave out people who are</Label>
        <div className="grid gap-2 sm:grid-cols-2">
          {choices.map((option) => (
            <Label
              key={option.value}
              className="flex items-center gap-2 font-normal"
            >
              <Checkbox
                className={checkboxClass}
                checked={spec.excludeGroups.includes(option.value)}
                onCheckedChange={() => toggleGroup(option.value)}
                aria-label={option.label}
              />
              {option.label}
            </Label>
          ))}
        </div>
        <FieldError message={errorUnder(errors, "audience.excludeGroups")} />
      </div>
      <AudienceEmailList
        id="audience-exclude-emails"
        label="Leave out these email addresses"
        emails={spec.excludeEmails}
        error={errorUnder(errors, "audience.excludeEmails")}
        onChange={(excludeEmails) => onChange({ ...spec, excludeEmails })}
      />
    </div>
  );
}
