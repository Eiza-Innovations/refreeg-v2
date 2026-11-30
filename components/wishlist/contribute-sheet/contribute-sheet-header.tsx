"use client";

import { X } from "lucide-react";

import { DialogClose } from "@/components/ui/dialog";

export function ContributeSheetHeader({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-hairline pb-5">
      <div className="min-w-0 flex-1">{children}</div>
      <DialogClose
        className="rounded-full p-1 text-ink/60 transition-colors hover:bg-ink/5 hover:text-ink"
        aria-label="Close"
      >
        <X className="h-5 w-5" />
      </DialogClose>
    </div>
  );
}
