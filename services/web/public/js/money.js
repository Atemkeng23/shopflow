// Money is handled in integer cents: 0.10 + 0.20 must be 0.30, not 0.30000000000000004.

const CENTS_PER_UNIT = 100;
const euro = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" });

/** "12.5", "12.50" or 12.5 -> 1250. The APIs send prices as JSON strings or numbers. */
export function toCents(amount) {
  const [units, fraction = ""] = String(amount).split(".");
  const sign = units.startsWith("-") ? -1 : 1;
  const wholeCents = Math.abs(parseInt(units, 10)) * CENTS_PER_UNIT;
  const fractionCents = parseInt((fraction + "00").slice(0, 2), 10);
  return sign * (wholeCents + fractionCents);
}

export function formatCents(cents) {
  return euro.format(cents / CENTS_PER_UNIT);
}

export function formatAmount(amount) {
  return formatCents(toCents(amount));
}
