import { P, Span } from "@/components/marketing/Typography";
import type { ContactRowProps } from "@/types/profile-types";

export function ContactRow({ label, value, fallback }: ContactRowProps) {
  return (
    <div className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0 @[420px]:flex-row @[420px]:items-start @[420px]:justify-between @[420px]:gap-4">
      <P className="shrink-0 md:text-sm text-sm text-ink/55">{label}</P>

      <P className="min-w-0 md:text-sm text-sm font-medium leading-relaxed text-ink [overflow-wrap:anywhere] @[420px]:text-right">
        {value || <Span className="font-normal text-ink/40">{fallback}</Span>}
      </P>
    </div>
  );
}
