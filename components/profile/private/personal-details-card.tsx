import { Small } from "@/components/marketing/Typography";
import { cn } from "@/lib/utils";
import { profileCardClass } from "@/lib/profile-styles";
import { Card } from "@/components/ui/card";
import { Span } from "@/components/marketing/Typography";
import { optionLabel } from "@/lib/options/option-label";
import type {
  PersonalDetailsCardProps,
  DetailRow,
} from "@/types/profile-types";
import { Eyebrow } from "@/components/ui/eyebrow";
import {
  accountTypeOptions,
  genderOptions,
} from "@/lib/options/profile.options";

export function PersonalDetailsCard({
  fullName,
  displayName,
  username,
  gender,
  accountType,
  location,
}: PersonalDetailsCardProps) {
  const genderLabel = optionLabel(genderOptions, gender ?? "");
  const rows: DetailRow[] = [
    { label: "Full name", value: fullName },
    { label: "Display name", value: displayName },
    { label: "Username", value: username ? `@${username}` : null },
    { label: "Gender", value: genderLabel, isPrivate: true },
    {
      label: "Account type",
      value: optionLabel(accountTypeOptions, accountType ?? "individual"),
    },
    { label: "Location", value: location },
  ];

  return (
    <Card variant="surface" className={cn(profileCardClass, "sm:px-8")}>
      <Eyebrow className="text-ink/45">Personal details</Eyebrow>
      <dl className="mt-2">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-start justify-between gap-6 border-b border-hairline py-4 last:border-b-0 last:pb-0"
          >
            <dt className="shrink-0 text-sm text-ink/55">{row.label}</dt>
            <dd className="min-w-0 flex-1 text-right text-[15px] font-medium text-ink sm:max-w-[60%]">
              {row.value ? (
                <Span className="break-words">{row.value}</Span>
              ) : (
                <Span className="font-normal text-ink/40">Not added</Span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <Small className="block mt-4 text-xs text-ink/45">
        Private details are never shown on your public profile.
      </Small>
    </Card>
  );
}
