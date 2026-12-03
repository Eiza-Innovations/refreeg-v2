import { Card } from "@/components/ui/card";
import { Eyebrow } from "@/components/ui/eyebrow";
import { formatNaira } from "@/components/giving/format";
import { itemEffectiveTarget } from "@/lib/wishlist/commission-ui";
import type { WishlistWithItems } from "@/types";

export function WishlistSummaryPanel({
  wishlist,
}: {
  wishlist: WishlistWithItems;
}) {
  const contributed = wishlist.items.reduce(
    (sum, item) => sum + item.contributed,
    0,
  );
  const target = wishlist.items.reduce(
    (sum, item) => sum + itemEffectiveTarget(item),
    0,
  );
  const funded = wishlist.items.filter((item) => item.funded_at).length;
  const progress = target > 0 ? Math.min(1, contributed / target) : 0;

  return (
    <Card variant="ink" className="rounded-2xl border-none p-5 sm:p-6">
      <Eyebrow className="text-white/60">Given so far</Eyebrow>
      <p className="mt-2 font-fraunces text-3xl font-medium text-white sm:text-4xl">
        {formatNaira(contributed)}
      </p>
      <p className="mt-2 text-[13px] text-white/60">
        of {formatNaira(target)} target
        {funded > 0 &&
          ` · ${funded} ${funded === 1 ? "item" : "items"} fully funded`}
      </p>
      {target > 0 && (
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
          <div
            className="h-full rounded-full bg-white/80"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>
      )}
    </Card>
  );
}
