"use client";

import { useEffect, useRef, useState } from "react";

import { formatNaira } from "@/components/giving/format";
import { Eyebrow } from "@/components/ui/eyebrow";
import { formatDate } from "@/lib/format-date";
import { cn } from "@/lib/utils";
import type { WishlistContributor } from "@/types";

/** On small screens the list shows this many givers, then scrolls. */
const VISIBLE_BEFORE_SCROLL = 8;

/**
 * On desktop (lg and up) the card's height is capped by the --givers-max CSS
 * variable, which WishlistView sets so the card never grows past the bottom
 * of the last item card. The 8-giver rule is skipped there.
 */
const DESKTOP_QUERY = "(min-width: 1024px)";

export function WishlistGivers({
  contributors,
  isOwner = false,
}: {
  contributors: WishlistContributor[];
  /** Only the owner's own page says "Your givers". */
  isOwner?: boolean;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const [mobileMaxHeight, setMobileMaxHeight] = useState<number | null>(null);
  const [overflowing, setOverflowing] = useState(false);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const desktop = window.matchMedia(DESKTOP_QUERY);

    const measure = () => {
      if (desktop.matches || contributors.length <= VISIBLE_BEFORE_SCROLL) {
        setMobileMaxHeight(null);
      } else {
        // Cap the list at the bottom of the 8th giver. Measuring (instead of
        // a fixed height) stays exact when givers leave long messages.
        const eighth = list.children[VISIBLE_BEFORE_SCROLL - 1] as
          HTMLElement | undefined;
        if (eighth) setMobileMaxHeight(eighth.offsetTop + eighth.offsetHeight);
      }
      setOverflowing(list.scrollHeight > list.clientHeight + 1);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    if (list.parentElement) observer.observe(list.parentElement);
    desktop.addEventListener("change", measure);
    return () => {
      observer.disconnect();
      desktop.removeEventListener("change", measure);
    };
  }, [contributors]);

  return (
    <div className="flex flex-col rounded-2xl border border-hairline bg-surface p-5 lg:max-h-[var(--givers-max,none)]">
      <Eyebrow className="shrink-0 text-ink/45">
        {isOwner ? "Your givers" : "Givers"}
      </Eyebrow>

      <ul
        ref={listRef}
        style={
          mobileMaxHeight !== null ? { maxHeight: mobileMaxHeight } : undefined
        }
        tabIndex={overflowing ? 0 : undefined}
        aria-label={overflowing ? "Givers, scrollable list" : undefined}
        className={cn(
          "relative mt-2 min-h-0 flex-1 space-y-4 lg:overflow-y-auto",
          mobileMaxHeight !== null && "overflow-y-auto",
          overflowing && "pr-2 [scrollbar-width:thin]",
        )}
      >
        {contributors.map((giver) => (
          <li
            key={giver.id}
            className="border-b border-hairline pb-4 last:border-none last:pb-0"
          >
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm font-semibold text-ink">
                {giver.name || "A giver"}
                {giver.isAnonymous && (
                  <span className="ml-1.5 text-[12px] font-normal text-ink/45">
                    (gave anonymously)
                  </span>
                )}
              </p>
              <p className="shrink-0 text-sm font-semibold text-forest">
                {formatNaira(giver.amount)}
              </p>
            </div>
            <p className="mt-0.5 text-[12px] text-ink/50">
              for {giver.itemName} ·{" "}
              {giver.createdAt ? formatDate(giver.createdAt) : ""}
            </p>
            {giver.message && (
              <p className="mt-1.5 rounded-lg bg-bone px-3 py-2 text-[13px] italic leading-5 text-ink/70">
                &ldquo;{giver.message}&rdquo;
              </p>
            )}
          </li>
        ))}
      </ul>

      {/* {overflowing && (
        <p className="mt-3 shrink-0 text-[12px] text-ink/45">
          {contributors.length} givers. Scroll to see everyone.
        </p>
      )} */}
    </div>
  );
}
