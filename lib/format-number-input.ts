const MAX_DIGITS = 12;

export function formatThousands(raw: string, preserveDecimals = false): string {
  if (preserveDecimals) {
    const decimal = /^(-?\d*)(\.\d*)?$/.exec(raw.replaceAll(",", ""));
    if (!decimal) return raw;

    const [, whole, fraction = ""] = decimal;
    return groupDigits(whole) + fraction;
  }

  const digits = raw
    .replace(/\D/g, "")
    .replace(/^0+(?=\d)/, "")
    .slice(0, MAX_DIGITS);
  return groupDigits(digits);
}

function groupDigits(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
