"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";
import { ContributeSheetHeader } from "./contribute-sheet-header";

export function SignInPromptPanel({
  wishlistTitle,
  itemName,
  signInHref,
}: {
  wishlistTitle: string;
  itemName: string;
  signInHref: string;
}) {
  return (
    <div className="rounded-3xl bg-surface p-6 sm:p-7">
      <ContributeSheetHeader>
        <p className="text-[13px] text-ink/55">{wishlistTitle}</p>
        <p className="mt-0.5 font-semibold leading-snug text-ink">{itemName}</p>
      </ContributeSheetHeader>
      <div className="py-8 text-center">
        <p className="font-fraunces text-2xl text-ink">Sign in to give</p>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-ink/70">
          It takes a minute, and you&apos;ll come straight back to this gift.
        </p>
        <Link href={signInHref}>
          <Button variant="ink" className="mt-6 h-12 w-full rounded-2xl">
            Sign in to give
          </Button>
        </Link>
        <p className="mt-3 text-xs text-ink/50">
          New here? The same link takes you to sign-up and back.
        </p>
      </div>
    </div>
  );
}
