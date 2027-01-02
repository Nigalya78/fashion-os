const IST_MS = 5.5 * 60 * 60_000;

export const date = (value: Date) => value.toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

/** Midnight on the 1st of this month in India. */
export function monthStart(now = new Date()): Date {
  const india = new Date(now.getTime() + IST_MS);
  return new Date(Date.UTC(india.getUTCFullYear(), india.getUTCMonth(), 1) - IST_MS);
}

/** A single search box value; repeated query parameters are ignored. */
export const queryText = (value: string | string[] | undefined) => (typeof value === "string" ? value.trim().slice(0, 60) : "");

/** "Growth, 1 month", or what else a payment was for. */
export const paidFor = (p: { months: number; plan: { name: string } | null }) =>
  `${p.plan ? `${p.plan.name}, ` : ""}${p.months === 0 ? "moved up" : p.months === 1 ? "1 month" : `${p.months} months`}`;

/** Downloads as a file, and is never kept by a browser or a server on the way. */
export const csvFile = (text: string, name: string) => new Response(text, {
  headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"`, "Cache-Control": "no-store" },
});
