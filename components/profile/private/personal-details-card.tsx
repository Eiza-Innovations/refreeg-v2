import { Eyebrow } from "@/components/ui/eyebrow";
import { accountTypeLabel } from "@/lib/options/profile.options";

interface PersonalDetailsCardProps {
  fullName: string | null;
  displayName: string | null;
  username?: string | null;
  gender?: string | null;
  accountType?: string | null;
  location?: string | null;
}

type DetailRow = {
  label: string;
  value: string | null | undefined;
  isPrivate?: boolean;
};

export function PersonalDetailsCard({
  fullName,
  displayName,
  username,
  gender,
  accountType,
  location,
}: PersonalDetailsCardProps) {
  const genderLabel = gender
    ? gender.charAt(0).toUpperCase() + gender.slice(1)
    : null;
  const rows: DetailRow[] = [
    { label: "Full name", value: fullName },
    { label: "Display name", value: displayName },
    { label: "Username", value: username ? `@${username}` : null },
    { label: "Gender", value: genderLabel, isPrivate: true },
    { label: "Account type", value: accountTypeLabel(accountType) },
    { label: "Location", value: location },
  ];

  return (
    <div className="rounded-2xl border border-hairline bg-white p-5 sm:p-6 sm:px-8">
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
                <span className="break-words">{row.value}</span>
              ) : (
                <span className="font-normal text-ink/40">Not added</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-xs text-ink/45">
        Private details are never shown on your public profile.
      </p>
    </div>
  );
}
