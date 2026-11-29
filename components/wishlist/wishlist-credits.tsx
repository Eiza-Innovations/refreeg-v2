"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "nextjs-toploader/app";

import { Button } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/eyebrow";
import { toast } from "@/hooks/use-toast";
import { formatNaira } from "@/components/giving/format";
import {
  allocateWishlistCredit,
  listWishlistCredits,
} from "@/actions/wishlists/wishlist-actions";
import type { WishlistItem } from "@/types";

/**
 * Owner-only callout: overflow residue that no item could absorb is held on
 * the wishlist until the owner allocates it to an item that needs it.
 */
export function WishlistCredits({
  wishlistId,
  items,
}: {
  wishlistId: string;
  items: WishlistItem[];
}) {
  const router = useRouter();
  const [credits, setCredits] = useState<
    { id: string; amount: number; createdAt: string | null }[]
  >([]);
  const [targets, setTargets] = useState<Record<string, string>>({});
  const [allocating, setAllocating] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await listWishlistCredits(wishlistId);
    setCredits(result.success && result.data ? result.data : []);
  }, [wishlistId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (credits.length === 0) return null;

  const allocate = async (creditId: string) => {
    const targetItemId = targets[creditId];
    if (!targetItemId) return;
    setAllocating(creditId);
    const result = await allocateWishlistCredit(creditId, targetItemId);
    setAllocating(null);
    if (result.success) {
      toast({
        title: "Credit allocated",
        description: "The item's progress now includes this gift.",
      });
      await load();
      router.refresh();
    } else {
      toast({
        title: result.error || "Could not allocate the credit",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="rounded-2xl border border-hairline bg-surface p-5">
      <Eyebrow className="text-ink/45">Unallocated gift credit</Eyebrow>
      <p className="mt-2 text-[13px] leading-5 text-ink/60">
        A giver&apos;s extra arrived when the wishlist filled up. Move it onto
        any item that needs at least this much.
      </p>
      <ul className="mt-3 space-y-3">
        {credits.map((credit) => {
          const options = items.filter(
            (item) =>
              !item.funded_at && item.price - item.contributed >= credit.amount,
          );
          return (
            <li
              key={credit.id}
              className="rounded-xl border border-hairline p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-forest">
                  {formatNaira(credit.amount)}
                </span>
                {options.length > 0 && (
                  <Button
                    variant="ink"
                    size="sm"
                    disabled={allocating === credit.id}
                    onClick={() => void allocate(credit.id)}
                  >
                    {allocating === credit.id ? "Allocating…" : "Allocate"}
                  </Button>
                )}
              </div>
              {options.length > 0 ? (
                <select
                  aria-label={`Allocate ${formatNaira(credit.amount)} to an item`}
                  value={targets[credit.id] ?? ""}
                  onChange={(event) =>
                    setTargets((current) => ({
                      ...current,
                      [credit.id]: event.target.value,
                    }))
                  }
                  className="mt-2 h-10 w-full rounded-lg border border-hairline bg-bone px-3 text-sm text-ink outline-none focus:border-ink/40"
                >
                  <option value="" disabled>
                    Pick an item…
                  </option>
                  {options.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} — needs{" "}
                      {formatNaira(item.price - item.contributed)} more
                    </option>
                  ))}
                </select>
              ) : (
                <p className="mt-2 text-[13px] text-ink/55">
                  No open item needs this much right now.
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
