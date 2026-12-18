import type {
  EizaSupplyAction,
  EizaSupplyPreview,
  EizaSupplyTotals,
} from "@/types/eiza-supply-types";

export const EIZA_SUPPLY_CAP = 250_000_000;

export const formatCoins = (value: number) => value.toLocaleString("en-US");

/** Supply before and after a change, and why the change is not allowed. */
export function previewSupplyChange(
  totals: EizaSupplyTotals,
  action: EizaSupplyAction,
  amount: number,
): EizaSupplyPreview {
  const totalNow = totals.totalSupply;
  const totalAfter = action === "mint" ? totalNow + amount : totalNow - amount;
  const treasury = totalNow - totals.inCirculation;

  let error: string | null = null;
  if (action === "mint" && totalAfter > EIZA_SUPPLY_CAP) {
    error = `Minting this would pass the ${formatCoins(EIZA_SUPPLY_CAP)} cap`;
  }
  // Coins users hold can't be burned, only what's left in the treasury.
  if (action === "burn" && amount > treasury) {
    error = `Only ${formatCoins(Math.max(treasury, 0))} EIZA is in the treasury to burn`;
  }

  return {
    totalNow,
    totalAfter,
    remainingUnderCap: EIZA_SUPPLY_CAP - totalAfter,
    error,
  };
}
