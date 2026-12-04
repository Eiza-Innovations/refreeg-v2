import { P, Small } from "@/components/marketing/Typography";
import { Button } from "@/components/ui/button";
import type { MobileDonateBarProps } from "@/types/campaign-view-types";

export function MobileDonateBar({ raised, onDonate }: MobileDonateBarProps) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-hairline bg-surface/95 px-4 py-3 shadow-elevated backdrop-blur-xl sm:hidden">
      <div className="mx-auto flex max-w-md items-center gap-4">
        <div className="min-w-0">
          <Small className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-ink/60">
            Raised
          </Small>
          <P className="truncate font-fraunces font-medium text-ink md:text-base">
            ₦{raised.toLocaleString()}
          </P>
        </div>
        <Button
          type="button"
          variant="ink"
          onClick={onDonate}
          className="h-11 flex-1 rounded-xl"
        >
          Donate now
        </Button>
      </div>
    </div>
  );
}
