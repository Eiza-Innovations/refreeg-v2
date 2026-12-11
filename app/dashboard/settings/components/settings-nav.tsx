"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Span } from "@/components/marketing/Typography";
import {
  closeAccountOption,
  settingsRootHref,
  visibleSettingsSections,
} from "@/lib/options/settings.options";
import type { SettingsNavProps } from "@/types/settings-types";

export function SettingsNav({ isOrganization, isVerified }: SettingsNavProps) {
  const pathname = usePathname();

  const items = visibleSettingsSections(isOrganization);

  return (
    <nav className="space-y-1" aria-label="Settings">
      <Eyebrow className="mb-3 px-3 text-ink/45">Settings</Eyebrow>
      <ul className="space-y-0.5">
        {items.map((item, index) => {
          // The settings landing page shows the first section.
          const active =
            pathname === item.value ||
            pathname.startsWith(`${item.value}/`) ||
            (pathname === settingsRootHref && index === 0);
          const showTodo = "verification" in item && isVerified === false;
          return (
            <li key={item.value}>
              <Link
                href={item.value}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center justify-between rounded-full px-3 py-2 text-sm transition-colors",
                  active
                    ? "bg-cream-muted font-semibold text-ink"
                    : "font-medium text-ink/60 hover:bg-cream-muted/70 hover:text-ink",
                )}
              >
                <Span>{item.label}</Span>
                {showTodo ? (
                  <Badge
                    variant="pending"
                    className="rounded-md px-1.5 py-0 text-[10px] tracking-wide"
                  >
                    TODO
                  </Badge>
                ) : null}
              </Link>
            </li>
          );
        })}
        <li>
          <Link
            href={closeAccountOption.value}
            className="flex items-center rounded-full px-3 py-2 text-sm font-medium text-rust transition-colors hover:bg-rust/5"
          >
            {closeAccountOption.label}
          </Link>
        </li>
      </ul>
    </nav>
  );
}
