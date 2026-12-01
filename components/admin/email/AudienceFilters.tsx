"use client";

import { AudienceChoiceField } from "@/components/admin/email/AudienceChoiceField";
import { AudienceInputField } from "@/components/admin/email/AudienceInputField";
import {
  fromYesNoValue,
  numberOrUndefined,
  yesNoValue,
} from "@/lib/email/audience-filter-input";
import {
  booleanFilterOptions,
  kycFilterOptions,
  yesNoAnyOptions,
} from "@/lib/options/email-audience-filter.options";
import { LOCATION_MAX } from "@/lib/schemas/email-audience.schema";
import type {
  AudienceFilters as Filters,
  AudiencePanelProps,
} from "@/types/email-audience-types";

export function AudienceFilters({
  spec,
  errors,
  onChange,
}: AudiencePanelProps) {
  const { filters } = spec;
  const error = (field: keyof Filters) => errors[`audience.filters.${field}`];

  const setFilter = <K extends keyof Filters>(key: K, value?: Filters[K]) => {
    const next = { ...filters };
    if (value === undefined || value === "") delete next[key];
    else next[key] = value;
    onChange({ ...spec, filters: next });
  };

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <AudienceInputField
        id="audience-location"
        label="Location contains"
        value={filters.location ?? ""}
        maxLength={LOCATION_MAX}
        placeholder="Lagos"
        error={error("location")}
        onChange={(event) => setFilter("location", event.target.value)}
      />
      <AudienceChoiceField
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

      <AudienceInputField
        id="audience-joined-from"
        label="Joined on or after"
        type="date"
        value={filters.joinedFrom ?? ""}
        error={error("joinedFrom")}
        onChange={(event) => setFilter("joinedFrom", event.target.value)}
      />
      <AudienceInputField
        id="audience-joined-to"
        label="Joined on or before"
        type="date"
        value={filters.joinedTo ?? ""}
        error={error("joinedTo")}
        onChange={(event) => setFilter("joinedTo", event.target.value)}
      />

      <AudienceInputField
        id="audience-last-donated"
        label="Gave in the last (days)"
        type="number"
        min={1}
        value={filters.lastDonatedWithinDays ?? ""}
        error={error("lastDonatedWithinDays")}
        onChange={(event) =>
          setFilter(
            "lastDonatedWithinDays",
            numberOrUndefined(event.target.value),
          )
        }
      />
      <AudienceInputField
        id="audience-min-total"
        label="Gave at least (₦)"
        type="number"
        min={0}
        value={filters.minTotalDonated ?? ""}
        error={error("minTotalDonated")}
        onChange={(event) =>
          setFilter("minTotalDonated", numberOrUndefined(event.target.value))
        }
      />
      <AudienceInputField
        id="audience-min-count"
        label="Number of donations at least"
        type="number"
        min={0}
        value={filters.minDonationCount ?? ""}
        error={error("minDonationCount")}
        onChange={(event) =>
          setFilter("minDonationCount", numberOrUndefined(event.target.value))
        }
      />

      {booleanFilterOptions.map(({ label, value: key }) => (
        <AudienceChoiceField
          key={key}
          id={`audience-${key}`}
          label={label}
          value={yesNoValue(filters[key])}
          options={yesNoAnyOptions}
          onChange={(choice) => setFilter(key, fromYesNoValue(choice))}
        />
      ))}
    </div>
  );
}
