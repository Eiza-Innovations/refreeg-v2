import type { MouseEvent } from "react";
import { causePublicPath } from "@/lib/causes/slug";
import type { DiscoverItem } from "@/types/discover-types";

/** Stops the click reaching the card's link. */
export const stop = (fn: () => void) => (e: MouseEvent) => {
  e.preventDefault();
  e.stopPropagation();
  fn();
};

/** One status chip, highest priority first. */
export function statusChip(item: DiscoverItem, tone: "solid" | "soft") {
  const solid = tone === "solid";
  if (item.paused)
    return { label: "Paused", className: "bg-gold text-gold-foreground" };
  if (item.urgent && item.daysLeft != null)
    return {
      label: solid
        ? `Urgent · ${item.daysLeft} ${item.daysLeft === 1 ? "day" : "days"}`
        : "Urgent",
      className: solid ? "bg-rust text-white" : "bg-rust/10 text-rust",
    };
  if (item.percent >= 90 && item.percent < 100)
    return {
      label: `${item.percent}% funded`,
      className: solid ? "bg-forest text-lime" : "bg-forest/10 text-forest",
    };
  return null;
}

export const CHIP =
  "inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider";

export const giftsLabel = (item: DiscoverItem) =>
  item.giftCount
    ? `${item.giftCount.toLocaleString()} gave`
    : "Be the first to give";

export const hrefFor = (item: DiscoverItem) =>
  item.type === "campaign" ? causePublicPath(item) : `/petitions/${item.id}`;
