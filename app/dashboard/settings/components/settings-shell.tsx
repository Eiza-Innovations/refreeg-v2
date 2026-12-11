import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { SettingsNav } from "./settings-nav";
import { settingsRootHref } from "@/lib/options/settings.options";
import type { SettingsShellProps } from "@/types/settings-types";

export function SettingsShell({
  children,
  isOrganization,
  isVerified,
  hideNav = false,
  header,
  phoneContent,
}: SettingsShellProps) {
  // The landing page brings its own phone content, so it needs no way back.
  const showBackLink = !hideNav && !phoneContent;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
      {showBackLink && (
        <Link
          href={settingsRootHref}
          className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-ink/60 transition-colors hover:text-ink lg:hidden"
        >
          <ArrowLeft className="h-4 w-4" />
          All settings
        </Link>
      )}
      {header}

      <div
        className={cn(
          "gap-10",
          hideNav ? "block" : "lg:grid lg:grid-cols-[200px_minmax(0,1fr)]",
        )}
      >
        {!hideNav && (
          <aside className="hidden lg:block">
            <div className="sticky top-24">
              <SettingsNav
                isOrganization={isOrganization}
                isVerified={isVerified}
              />
            </div>
          </aside>
        )}
        <div className={cn("min-w-0", phoneContent && "hidden lg:block")}>
          {children}
        </div>
        {phoneContent && <div className="lg:hidden">{phoneContent}</div>}
      </div>
    </div>
  );
}
