"use client";

import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  fieldClass,
  selectContentClass,
  selectItemClass,
  selectTriggerClass,
} from "@/components/ui/field-styles";
import {
  booleanFilterFields,
  kycFilterOptions,
  yesNoAnyOptions,
} from "@/lib/options/email-audience-filter.options";
import { LOCATION_MAX } from "@/lib/schemas/email-audience.schema";
import type {
  AudienceFilters as Filters,
  AudiencePanelProps,
} from "@/types/email-audience-types";

type ChoiceProps = {
  id: string;
  label: string;
  value: string;
  options: readonly { label: string; value: string }[];
  onChange: (value: string) => void;
};

function Choice({ id, label, value, options, onChange }: ChoiceProps) {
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

const yesNoValue = (value: boolean | undefined) =>
  value === undefined ? "any" : value ? "yes" : "no";

const numberOrUndefined = (text: string) =>
  text === "" || Number.isNaN(Number(text)) ? undefined : Number(text);

export function AudienceFilters({
  spec,
  errors,
  onChange,
}: AudiencePanelProps) {
  const { filters } = spec;

  const setFilter = <K extends keyof Filters>(key: K, value?: Filters[K]) => {
    const next = { ...filters };
    if (value === undefined || value === "") delete next[key];
    else next[key] = value;
    onChange({ ...spec, filters: next });
  };

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor="audience-location">Location contains</Label>
        <Input
          id="audience-location"
          className={fieldClass}
          value={filters.location ?? ""}
          maxLength={LOCATION_MAX}
          placeholder="Lagos"
          onChange={(event) => setFilter("location", event.target.value)}
        />
        <FieldError message={errors["audience.filters.location"]} />
      </div>
      <Choice
        id="audience-kyc"
        label="Identity check"
        value={filters.kyc ?? "any"}
        options={kycFilterOptions}
        onChange={(value) =>
          setFilter(
            "kyc",
            value === "any" ? undefined : (value as Filters["kyc"]),
          )
        }
      />

      <div className="space-y-1.5">
        <Label htmlFor="audience-joined-from">Joined on or after</Label>
        <Input
          id="audience-joined-from"
          type="date"
          className={fieldClass}
          value={filters.joinedFrom ?? ""}
          onChange={(event) => setFilter("joinedFrom", event.target.value)}
        />
        <FieldError message={errors["audience.filters.joinedFrom"]} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="audience-joined-to">Joined on or before</Label>
        <Input
          id="audience-joined-to"
          type="date"
          className={fieldClass}
          value={filters.joinedTo ?? ""}
          onChange={(event) => setFilter("joinedTo", event.target.value)}
        />
        <FieldError message={errors["audience.filters.joinedTo"]} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="audience-last-donated">Gave in the last (days)</Label>
        <Input
          id="audience-last-donated"
          type="number"
          min={1}
          className={fieldClass}
          value={filters.lastDonatedWithinDays ?? ""}
          onChange={(event) =>
            setFilter(
              "lastDonatedWithinDays",
              numberOrUndefined(event.target.value),
            )
          }
        />
        <FieldError
          message={errors["audience.filters.lastDonatedWithinDays"]}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="audience-min-total">Gave at least (₦)</Label>
        <Input
          id="audience-min-total"
          type="number"
          min={0}
          className={fieldClass}
          value={filters.minTotalDonated ?? ""}
          onChange={(event) =>
            setFilter("minTotalDonated", numberOrUndefined(event.target.value))
          }
        />
        <FieldError message={errors["audience.filters.minTotalDonated"]} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="audience-min-count">Number of donations at least</Label>
        <Input
          id="audience-min-count"
          type="number"
          min={0}
          className={fieldClass}
          value={filters.minDonationCount ?? ""}
          onChange={(event) =>
            setFilter("minDonationCount", numberOrUndefined(event.target.value))
          }
        />
        <FieldError message={errors["audience.filters.minDonationCount"]} />
      </div>

      {booleanFilterFields.map(({ key, label }) => (
        <Choice
          key={key}
          id={`audience-${key}`}
          label={label}
          value={yesNoValue(filters[key])}
          options={yesNoAnyOptions}
          onChange={(value) =>
            setFilter(key, value === "any" ? undefined : value === "yes")
          }
        />
      ))}
    </div>
  );
}
