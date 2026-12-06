import { cn } from "@/lib/utils";
import { profileCardClass } from "@/lib/profile-styles";
import { Card } from "@/components/ui/card";
import { Heading, Span } from "@/components/marketing/Typography";
import { formatMonthYear } from "@/lib/format-month-year";
import { optionLabel } from "@/lib/options/option-label";
import type { ProfileOverviewHeaderProps } from "@/types/profile-types";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { BadgeCheck } from "lucide-react";
import { getMediaUrl } from "@/lib/s3/media";
import { accountTypeOptions } from "@/lib/options/profile.options";
import { initialsOf } from "@/components/profile/profile-display";

export function ProfileOverviewHeader({
  fullName,
  profilePhoto,
  isVerified,
  accountType,
  location,
  createdAt,
  username,
}: ProfileOverviewHeaderProps) {
  const memberSince = Number.isNaN(new Date(createdAt).getTime())
    ? null
    : formatMonthYear(createdAt);

  const meta = [
    optionLabel(accountTypeOptions, accountType ?? "individual"),
    location,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Card
      variant="surface"
      className={cn(
        profileCardClass,
        "flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between lg:px-8",
      )}
    >
      <div className="flex min-w-0 flex-col items-center gap-4 sm:flex-row sm:gap-5">
        <Avatar className="h-20 w-20 shrink-0 border border-hairline sm:h-20 sm:w-20">
          <AvatarImage
            src={getMediaUrl(profilePhoto) || ""}
            alt={fullName || "Your profile"}
          />

          <AvatarFallback className="bg-forest text-2xl font-semibold text-lime">
            {initialsOf(fullName || "U")}
          </AvatarFallback>
        </Avatar>

        <div className="min-w-0 text-center sm:text-left">
          <Heading
            size="card"
            as="h1"
            className="break-words font-fraunces text-xl font-semibold leading-tight tracking-tight text-ink sm:text-3xl"
          >
            {fullName || "Your profile"}

            {isVerified && (
              <Span
                aria-label="Verified"
                className="ml-2 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-forest align-middle text-surface"
              >
                <BadgeCheck className="h-3.5 w-3.5" />
              </Span>
            )}
          </Heading>

          <div className="mt-2 text-sm leading-relaxed text-ink/60">
            {meta && <Span>{meta}</Span>}

            {meta && memberSince && (
              <Span className="hidden sm:inline"> · </Span>
            )}

            {memberSince && (
              <Span className="block sm:inline">
                Member since {memberSince}
              </Span>
            )}
          </div>
        </div>
      </div>

      <div className="flex w-full shrink-0 gap-2.5 sm:w-auto sm:gap-3">
        {username && (
          <Button
            asChild
            variant="outline"
            className="h-11 flex-1 rounded-lg border-ink/20 bg-white px-3 text-ink hover:bg-cream-muted sm:flex-none sm:px-4"
          >
            <Link href={`/${username}`}>See public view</Link>
          </Button>
        )}

        <Button
          asChild
          variant="ink"
          className="h-11 flex-1 rounded-lg bg-ink px-3 text-ink-foreground sm:flex-none sm:px-4"
        >
          <Link href="/dashboard/profile/edit">Edit profile</Link>
        </Button>
      </div>
    </Card>
  );
}
