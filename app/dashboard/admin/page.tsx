import Link from "next/link";
import { AdminOverview } from "@/components/admin/overview/admin-overview";
import { auth } from "@/lib/auth/auth";

export const metadata = {
  title: "Overview | RefreeG Admin",
  robots: { index: false, follow: false },
};

const LAGOS = "Africa/Lagos";

function greetingFor(now: Date) {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: LAGOS,
    }).format(now),
  );
  return hour < 12
    ? "Good morning"
    : hour < 17
      ? "Good afternoon"
      : "Good evening";
}

export default async function AdminOverviewPage() {
  const session = await auth();
  const now = new Date();
  const firstName = session?.user?.name?.trim().split(/\s+/)[0];

  return (
    <div className="space-y-4">
      <Link
        className="text-sm text-blue-accent underline"
        href="/dashboard/admin/crypto"
      >
        Crypto operations
      </Link>
      <AdminOverview
        greeting={`${greetingFor(now)}${firstName ? `, ${firstName}` : ""}`}
        dateLine={new Intl.DateTimeFormat("en-GB", {
          weekday: "long",
          day: "numeric",
          month: "long",
          timeZone: LAGOS,
        }).format(now)}
      />
    </div>
  );
}
