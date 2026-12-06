import { cn } from "@/lib/utils";
import type { VerificationActionProps } from "@/types/profile-types";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

export function VerificationAction({
  href,
  children,
  verified = false,
}: VerificationActionProps) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-1.5 self-start text-sm font-semibold underline-offset-2 hover:underline",
        verified ? "text-forest" : "text-ink",
      )}
    >
      {children}
      <ArrowRight className="h-3.5 w-3.5 shrink-0" />
    </Link>
  );
}
