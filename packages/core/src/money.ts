const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: 0 });

/** Money is stored as whole paise. Format only at the edge. */
export function formatPaise(paise: number): string {
  if (!Number.isSafeInteger(paise)) throw new Error("Money must be whole paise");
  return inr.format(paise / 100);
}
