const format = (digits: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: digits, minimumFractionDigits: digits });
const whole = format(0);
const withPaise = format(2);

/** Money is stored as whole paise. Format only at the edge. */
export function formatPaise(paise: number): string {
  if (!Number.isSafeInteger(paise)) throw new Error("Money must be whole paise");
  // ₹149 or ₹149.90, never ₹149.9.
  return (paise % 100 ? withPaise : whole).format(paise / 100);
}

/** Whole percent off the crossed-out price, or 0 when there is no saving. */
export function percentOff(pricePaise: number, mrpPaise: number | null | undefined): number {
  return mrpPaise && mrpPaise > pricePaise ? Math.floor(((mrpPaise - pricePaise) * 100) / mrpPaise) : 0;
}
