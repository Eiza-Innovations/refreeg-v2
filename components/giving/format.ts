const naira = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  // Currency defaults to 2 minimum digits; older browsers throw when max is lower.
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export const formatNaira = (value: number | string | null | undefined) => {
  const amount = typeof value === "number" ? value : Number(value);
  return naira.format(Number.isFinite(amount) ? amount : 0);
};

export const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long" });

export { formatMonthYear } from "@/lib/format-month-year";

export function ordinalDay(iso: string) {
  const day = new Date(iso).getDate();
  const suffix =
    day % 10 === 1 && day !== 11
      ? "st"
      : day % 10 === 2 && day !== 12
        ? "nd"
        : day % 10 === 3 && day !== 13
          ? "rd"
          : "th";
  return `${day}${suffix}`;
}
