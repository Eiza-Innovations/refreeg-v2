import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Eyebrow } from "@/components/ui/eyebrow";

interface ContactCardProps {
  email: string | null;
  phone: string | null;
}

interface ContactRowProps {
  label: string;
  value: string | null;
  fallback: string;
}

function ContactRow({ label, value, fallback }: ContactRowProps) {
  return (
    <div className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0 @[420px]:flex-row @[420px]:items-start @[420px]:justify-between @[420px]:gap-4">
      <p className="shrink-0 text-sm text-ink/55">{label}</p>

      <p className="min-w-0 text-sm font-medium leading-relaxed text-ink [overflow-wrap:anywhere] @[420px]:text-right">
        {value || <span className="font-normal text-ink/40">{fallback}</span>}
      </p>
    </div>
  );
}

export function ContactCard({ email, phone }: ContactCardProps) {
  return (
    <div className="@container min-w-0 rounded-2xl border border-hairline bg-white p-5 sm:p-6">
      <Eyebrow className="text-ink/45">Contact</Eyebrow>

      <div className="mt-5 divide-y divide-hairline">
        <ContactRow label="Email" value={email} fallback="Not added" />

        <ContactRow label="Phone" value={phone} fallback="Not added" />
      </div>

      <div className="mt-5 flex flex-col gap-3 border-t border-hairline pt-4">
        <Link
          href="/dashboard/settings/account"
          className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-azure underline-offset-2 hover:underline"
        >
          Change email
          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
        </Link>

        <Link
          href="/dashboard/profile/edit"
          className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-azure underline-offset-2 hover:underline"
        >
          Edit phone number
          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
        </Link>
      </div>
    </div>
  );
}
