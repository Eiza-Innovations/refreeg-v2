import { cn } from "@/lib/utils";
import { profileCardClass } from "@/lib/profile-styles";
import { Card } from "@/components/ui/card";
import { ContactRow } from "./contact-row";
import type { ContactCardProps } from "@/types/profile-types";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Eyebrow } from "@/components/ui/eyebrow";

export function ContactCard({ email, phone }: ContactCardProps) {
  return (
    <Card
      variant="surface"
      className={cn(profileCardClass, "@container min-w-0 ")}
    >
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
    </Card>
  );
}
