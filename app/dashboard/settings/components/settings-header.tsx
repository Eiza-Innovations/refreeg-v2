import { Heading, Span } from "@/components/marketing/Typography";
import { cn } from "@/lib/utils";
import type { SettingsHeaderProps } from "@/types/settings-types";

/** The Settings page title, with a line of copy or an error under it. */
export function SettingsHeader({
  message = "Manage your account settings and preferences.",
  error,
}: SettingsHeaderProps) {
  return (
    <div className="mb-8 space-y-2">
      <Heading as="h1" size="subsection" className="font-semibold">
        Settings
      </Heading>
      <Span
        className={cn("block text-sm", error ? "text-rust" : "text-ink/60")}
      >
        {message}
      </Span>
    </div>
  );
}
