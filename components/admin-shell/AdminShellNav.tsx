"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  Building2,
  CircleDollarSign,
  Coins,
  Contact,
  Database,
  Flag,
  Gift,
  Handshake,
  Heart,
  Home,
  LayoutGrid,
  Mail,
  Megaphone,
  Receipt,
  ScrollText,
  TrendingUp,
  TriangleAlert,
  Users,
} from "lucide-react";
import { Span } from "@/components/marketing/Typography";
import { Eyebrow } from "@/components/ui/eyebrow";
import { useAdminShellSummary } from "@/hooks/use-admin-shell";
import { EMAIL_ADMIN_PATH } from "@/lib/email/admin-path";
import { cn } from "@/lib/utils";

type CountKey =
  | "campaigns"
  | "kyc"
  | "receipts"
  | "petitions"
  | "wishlists"
  | "organizations";

type NavItem = {
  title: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  countKey?: CountKey;
};

const navGroups: { label: string; items: NavItem[] }[] = [
  {
    label: "Insights",
    items: [
      {
        title: "Overview",
        href: "/dashboard/admin",
        icon: LayoutGrid,
      },
      {
        title: "Analytics",
        href: "/dashboard/admin/analytics",
        icon: BarChart3,
      },
      {
        title: "Campaign analytics",
        href: "/dashboard/admin/campaign-analytics",
        icon: TrendingUp,
      },
      {
        title: "Wishlist analytics",
        href: "/dashboard/admin/wishlist-analytics",
        icon: Heart,
      },
      {
        title: "API monitoring",
        href: "/dashboard/admin/api-monitoring",
        icon: Activity,
      },
      {
        title: "Crypto",
        href: "/dashboard/admin/crypto",
        icon: Coins,
      },
    ],
  },
  {
    label: "Money",
    items: [
      {
        title: "EIZA coins",
        href: "/dashboard/admin/eiza",
        icon: CircleDollarSign,
      },
    ],
  },
  {
    label: "Review",
    items: [
      {
        title: "Campaigns",
        href: "/dashboard/admin/causes",
        icon: Megaphone,
        countKey: "campaigns",
      },
      {
        title: "KYC",
        href: "/dashboard/admin/users/kyc",
        icon: Contact,
        countKey: "kyc",
      },
      {
        title: "Receipts",
        href: "/dashboard/admin/receipts",
        icon: Receipt,
        countKey: "receipts",
      },
      {
        title: "Petitions",
        href: "/dashboard/admin/petitions",
        icon: Flag,
        countKey: "petitions",
      },
      {
        title: "Wishlists",
        href: "/dashboard/admin/wishlists",
        icon: Gift,
        countKey: "wishlists",
      },
      {
        title: "Organizations",
        href: "/dashboard/admin/organizations/verifications",
        icon: Building2,
        countKey: "organizations",
      },
      {
        title: "Reports",
        href: "/dashboard/admin/api-reports",
        icon: TriangleAlert,
      },
    ],
  },
  {
    label: "People & growth",
    items: [
      { title: "Users", href: "/dashboard/admin/users", icon: Users },
      {
        title: "Partners",
        href: "/dashboard/admin/partners",
        icon: Handshake,
      },
      { title: "Email", href: EMAIL_ADMIN_PATH, icon: Mail },
    ],
  },
  {
    label: "System",
    items: [
      { title: "Logs", href: "/dashboard/admin/logs", icon: ScrollText },
      { title: "Cache", href: "/dashboard/admin/cache", icon: Database },
    ],
  },
];

const allHrefs = navGroups.flatMap((group) =>
  group.items.map((item) => item.href),
);

/** Longest matching href wins, so KYC doesn't also light up Users. */
const activeHref = (pathname: string) =>
  allHrefs
    .filter((href) => pathname === href || pathname.startsWith(`${href}/`))
    .sort((a, b) => b.length - a.length)[0];

export function AdminShellNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { counts } = useAdminShellSummary();
  const current = activeHref(pathname);

  return (
    <nav className="flex flex-col gap-5" aria-label="Admin">
      <div className="border-b border-hairline pb-3">
        <Link
          href="/"
          onClick={onNavigate}
          className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-ink/70 transition-colors hover:bg-ink/5 hover:text-ink"
        >
          <Home className="h-4 w-4 shrink-0" />
          <Span className="truncate">Back to home</Span>
        </Link>
      </div>

      {navGroups.map((group) => (
        <div key={group.label} className="flex flex-col gap-0.5">
          <Eyebrow className="px-3 pb-1 text-[10px] text-ink/40">
            {group.label}
          </Eyebrow>
          {group.items.map((item) => {
            const active = item.href === current;
            const count = item.countKey ? counts?.[item.countKey] : undefined;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
                  active
                    ? "bg-warm-neutral font-semibold text-ink"
                    : "font-medium text-ink/70 hover:bg-ink/5 hover:text-ink",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <Span className="flex-1 truncate">{item.title}</Span>
                {count ? (
                  <Span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                      active
                        ? "bg-ink text-cream"
                        : "bg-cream-muted text-ink/60",
                    )}
                  >
                    {count}
                  </Span>
                ) : null}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
