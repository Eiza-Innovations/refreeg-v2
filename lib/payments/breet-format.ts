const usdt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 });

export function formatUsdt(value: number | string) {
  const amount = Number(value);
  return usdt.format(Number.isFinite(amount) ? amount : 0);
}

export function cleanUsdtInput(value: string) {
  const [whole = "", ...rest] = value.replace(/[^\d.]/g, "").split(".");
  const decimals = rest.join("").slice(0, 6);
  const digits = whole.slice(0, 9);
  return rest.length > 0 ? `${digits}.${decimals}` : digits;
}

export function displayUsdtInput(clean: string) {
  const [whole, decimals] = clean.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return decimals === undefined ? grouped : `${grouped}.${decimals}`;
}
