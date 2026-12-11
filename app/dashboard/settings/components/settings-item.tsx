import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Span } from "@/components/marketing/Typography";
import { cn } from "@/lib/utils";
import type { SettingsItemProps } from "@/types/settings-types";

export function SettingsItem({
  title,
  description,
  href,
  icon,
  destructive,
}: SettingsItemProps) {
  return (
    <Link
      href={href}
      className={cn(
        "group flex items-center justify-between rounded-xl border border-hairline bg-surface px-4 py-4 transition-colors",
        "hover:bg-bone",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/30 focus-visible:ring-offset-2",
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-4">
        {icon ? (
          <div
            className={cn(
              "text-ink/40 transition-colors group-hover:text-ink",
              destructive && "text-rust/60 group-hover:text-rust",
            )}
          >
            {icon}
          </div>
        ) : null}

        <div className="min-w-0 flex-1">
          <Span
            className={cn(
              "block text-base font-medium text-ink",
              destructive && "text-rust",
            )}
          >
            {title}
          </Span>
          <Span className="mt-1 block text-sm text-ink/55">{description}</Span>
        </div>
      </div>

      <ChevronRight
        className={cn(
          "ml-4 h-5 w-5 text-ink/30 transition-transform group-hover:translate-x-0.5 group-hover:text-ink/60",
          destructive && "text-rust/40",
        )}
      />
    </Link>
  );
}
