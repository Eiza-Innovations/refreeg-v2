"use client";

import { useEffect, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/eyebrow";
import { FieldError } from "@/components/ui/field-error";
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
import { AudienceExclusions } from "@/components/admin/email/AudienceExclusions";
import { AudienceFilters } from "@/components/admin/email/AudienceFilters";
import { AudienceRecipients } from "@/components/admin/email/AudienceRecipients";
import { SaveAudienceDialog } from "@/components/admin/email/save-audience-dialog";
import { SavedAudienceMenu } from "@/components/admin/email/SavedAudienceMenu";
import {
  customizationCount,
  describeAudience,
} from "@/lib/email/audience-spec";
import { peopleLabel } from "@/lib/email/people-label";
import { emailAudienceOptions } from "@/lib/options/email-audience.options";
import type {
  AudienceFieldProps,
  EmailAudience,
} from "@/types/email-audience-types";
import { P, Small } from "@/components/marketing/Typography";

export function AudienceField({
  spec,
  reach,
  unmatched,
  error,
  errors,
  onChange,
}: AudienceFieldProps) {
  const custom = customizationCount(spec);
  const customized = custom > 0;
  const [open, setOpen] = useState(customized);
  const [saving, setSaving] = useState(false);

  // An audience loaded from outside (an announcement being edited, a saved
  // audience) arrives after the first render, so open the panel when it does.
  useEffect(() => {
    if (customized) setOpen(true);
  }, [customized]);

  return (
    <div className="space-y-3">
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_160px]">
        <div className="space-y-1.5">
          <Label htmlFor="announcement-audience">Audience</Label>
          <Select
            value={spec.base}
            onValueChange={(base) =>
              onChange({
                ...spec,
                base: base as EmailAudience,
                // Leaving out the group you start from would empty the list.
                excludeGroups: spec.excludeGroups.filter(
                  (group) => group !== base,
                ),
              })
            }
          >
            <SelectTrigger
              id="announcement-audience"
              className={selectTriggerClass}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className={selectContentClass}>
              {emailAudienceOptions.map((option) => (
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
          <FieldError message={errors.audience ?? error} />
        </div>
        <div className="space-y-1.5">
          <Label>Reach</Label>
          <P className="flex h-10 items-center rounded-xl bg-bone px-3 text-ink">
            {reach === null ? "…" : peopleLabel(reach)}
          </P>
        </div>
      </div>

      {spec.base === "specific_people" && (
        <AudienceRecipients
          spec={spec}
          unmatched={unmatched}
          errors={errors}
          onChange={onChange}
        />
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="surface"
          size="sm"
          className="gap-2"
          aria-expanded={open}
          onClick={() => setOpen((current) => !current)}
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden /> Narrow audience
          {custom > 0 && <Badge variant="forest">{custom}</Badge>}
        </Button>
        <SavedAudienceMenu onPick={onChange} />
        {custom > 0 && (
          <Button variant="surface" size="sm" onClick={() => setSaving(true)}>
            Save audience
          </Button>
        )}
      </div>

      {custom > 0 && (
        <Small className="block text-ink/60">{describeAudience(spec)}</Small>
      )}

      {open && (
        <div className="space-y-5 rounded-xl border border-hairline bg-bone/40 p-4">
          <div className="space-y-3">
            <Eyebrow>Narrow to people who match</Eyebrow>
            <AudienceFilters spec={spec} errors={errors} onChange={onChange} />
          </div>
          <div className="space-y-3">
            <Eyebrow>Leave out</Eyebrow>
            <AudienceExclusions
              spec={spec}
              errors={errors}
              onChange={onChange}
            />
          </div>
        </div>
      )}

      <SaveAudienceDialog
        open={saving}
        spec={spec}
        onClose={() => setSaving(false)}
      />
    </div>
  );
}
