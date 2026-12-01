"use client";

import { useEffect, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldError } from "@/components/ui/field-error";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { fieldClass } from "@/components/ui/field-styles";
import { emailAudienceOptions } from "@/lib/options/email-audience.options";
import type { AudiencePanelProps } from "@/types/email-audience-types";

/** Addresses may be separated by spaces, commas, semicolons or new lines. */
const parseEmails = (text: string) =>
  text
    .split(/[\s,;]+/)
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

/** First error at or below a path, since list items report as `path.3`. */
const errorUnder = (errors: AudiencePanelProps["errors"], path: string) =>
  Object.entries(errors).find(([key]) => key.startsWith(path))?.[1];

export function AudienceExclusions({
  spec,
  errors,
  onChange,
}: AudiencePanelProps) {
  // Typing needs the raw text (a trailing comma must survive), so it is kept
  // locally and re-synced only when the list changes from outside, such as
  // when a saved audience is loaded.
  const [text, setText] = useState(spec.excludeEmails.join("\n"));
  useEffect(() => {
    setText((current) =>
      parseEmails(current).join() === spec.excludeEmails.join()
        ? current
        : spec.excludeEmails.join("\n"),
    );
  }, [spec.excludeEmails]);

  const toggleGroup = (group: (typeof emailAudienceOptions)[number]["value"]) =>
    onChange({
      ...spec,
      excludeGroups: spec.excludeGroups.includes(group)
        ? spec.excludeGroups.filter((value) => value !== group)
        : [...spec.excludeGroups, group],
    });

  const choices = emailAudienceOptions.filter(
    (option) => option.value !== "all_users" && option.value !== spec.base,
  );

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Leave out people who are</Label>
        <div className="grid gap-2 sm:grid-cols-2">
          {choices.map((option) => (
            <label
              key={option.value}
              className="flex items-center gap-2 text-sm text-ink"
            >
              <Checkbox
                checked={spec.excludeGroups.includes(option.value)}
                onCheckedChange={() => toggleGroup(option.value)}
                aria-label={option.label}
              />
              {option.label}
            </label>
          ))}
        </div>
        <FieldError message={errorUnder(errors, "audience.excludeGroups")} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="audience-exclude-emails">
          Leave out these email addresses
        </Label>
        <Textarea
          id="audience-exclude-emails"
          rows={3}
          className={fieldClass}
          value={text}
          placeholder="one@example.com, two@example.com"
          onChange={(event) => {
            setText(event.target.value);
            onChange({
              ...spec,
              excludeEmails: parseEmails(event.target.value),
            });
          }}
        />
        <FieldError message={errorUnder(errors, "audience.excludeEmails")} />
      </div>
    </div>
  );
}
