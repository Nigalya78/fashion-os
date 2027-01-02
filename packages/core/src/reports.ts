import { withStore } from "@fashionos/db";
import { todayInIndia } from "./home-rules";
import { can, type PlanSource } from "./plans";

/** How far back a report can look. The long ones come with plans that have full reports. */
export const reportRanges = { 7: "7 days", 30: "30 days", 90: "90 days", 365: "12 months" } as const;
export type ReportDays = keyof typeof reportRanges;

const full = (days: number) => days > 30;
export const allowedRanges = (store: PlanSource) =>
  (Object.keys(reportRanges).map(Number) as ReportDays[]).filter((days) => !full(days) || can(store, "fullReports"));

/** What was asked for, or 30 days when it is odd or not in the plan. */
export const readRange = (store: PlanSource, asked: unknown): ReportDays => allowedRanges(store).find((days) => String(days) === String(asked)) ?? 30;

/** The first moment of a day in India. */
const startOfDay = (day: string) => new Date(`${day}T00:00:00+05:30`);
const addDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export interface ReportBar { key: string; orders: number; paise: number }

/** Sales of the last days up to today, next to the same number of days before. Cancelled and unpaid orders do not count. */
export async function salesReport(storeId: string, days: ReportDays, now = new Date()) {
  const today = todayInIndia(now);
  const first = addDays(today, 1 - days);
  const [from, before] = [startOfDay(first), startOfDay(addDays(first, -days))];
  const length = days === 365 ? 7 : 10; // a year is shown by month
  const [bars, previous, cancelled, products, methods] = await withStore(storeId, async (tx) => [
    await tx.$queryRaw<{ key: string; orders: number; paise: bigint }[]>`
      SELECT left(("createdAt" + interval '330 minutes')::date::text, ${length}::int) AS key, count(*)::int AS orders, sum("totalPaise")::bigint AS paise
      FROM "Order" WHERE "storeId" = ${storeId} AND status IN ('CONFIRMED', 'PACKED', 'SHIPPED', 'DELIVERED') AND "createdAt" >= ${from} GROUP BY 1`,
    await tx.$queryRaw<{ orders: number; paise: bigint | null }[]>`
      SELECT count(*)::int AS orders, sum("totalPaise")::bigint AS paise
      FROM "Order" WHERE "storeId" = ${storeId} AND status IN ('CONFIRMED', 'PACKED', 'SHIPPED', 'DELIVERED') AND "createdAt" >= ${before} AND "createdAt" < ${from}`,
    await tx.order.count({ where: { status: "CANCELLED", createdAt: { gte: from } } }),
    await tx.$queryRaw<{ id: string | null; title: string; pieces: number; paise: bigint }[]>`
      SELECT max(i."productId") AS id, max(i.title) AS title, sum(i.quantity)::int AS pieces, sum(i.quantity * i."unitPricePaise"::bigint)::bigint AS paise
      FROM "Order" o JOIN "OrderItem" i ON i."storeId" = o."storeId" AND i."orderId" = o.id
      WHERE o."storeId" = ${storeId} AND o.status IN ('CONFIRMED', 'PACKED', 'SHIPPED', 'DELIVERED') AND o."createdAt" >= ${from}
      GROUP BY coalesce(i."productId", i.title) ORDER BY pieces DESC, paise DESC LIMIT 10`,
    await tx.$queryRaw<{ method: string; orders: number; paise: bigint }[]>`
      SELECT "paymentMethod"::text AS method, count(*)::int AS orders, sum("totalPaise")::bigint AS paise
      FROM "Order" WHERE "storeId" = ${storeId} AND status IN ('CONFIRMED', 'PACKED', 'SHIPPED', 'DELIVERED') AND "createdAt" >= ${from}
      GROUP BY 1 ORDER BY paise DESC`,
  ] as const);

  // Days without an order are shown too, as a gap in the bars.
  const byKey = new Map(bars.map((b) => [b.key, b]));
  const keys = [...new Set(Array.from({ length: days }, (_, i) => addDays(first, i).slice(0, length)))];
  const filled: ReportBar[] = keys.map((key) => ({ key, orders: byKey.get(key)?.orders ?? 0, paise: Number(byKey.get(key)?.paise ?? 0) }));
  return {
    bars: filled,
    orders: filled.reduce((sum, b) => sum + b.orders, 0),
    paise: filled.reduce((sum, b) => sum + b.paise, 0),
    previous: { orders: previous[0]?.orders ?? 0, paise: Number(previous[0]?.paise ?? 0) },
    cancelled,
    products: products.map((p) => ({ ...p, paise: Number(p.paise) })),
    methods: methods.map((m) => ({ ...m, paise: Number(m.paise) })),
  };
}

/** One cell of a file for Excel or Sheets. Text that starts like a formula is kept as text. */
export function csvCell(value: unknown): string {
  const text = value == null ? "" : String(value);
  const safe = typeof value === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** A whole file. The mark at the start makes Excel read Tamil and other scripts correctly. */
export const toCsv = (rows: unknown[][]) => `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;

const MAX_ROWS = 10_000;
const rupees = (paise: number) => (paise / 100).toFixed(2);

/** Every order of the days asked for, newest first, as a file for Excel. */
export async function ordersCsv(storeId: string, days: ReportDays, now = new Date()): Promise<string> {
  const from = startOfDay(addDays(todayInIndia(now), 1 - days));
  const orders = await withStore(storeId, (tx) => tx.order.findMany({
    where: { createdAt: { gte: from } }, orderBy: { number: "desc" }, take: MAX_ROWS,
    include: { items: { select: { title: true, variantLabel: true, quantity: true } } },
  }));
  const rows = orders.map((o) => {
    const to = o.shippingAddress as Record<string, string>;
    return [o.number, todayInIndia(o.createdAt), o.status, o.returnStatus, o.paymentMethod, o.paidAt ? todayInIndia(o.paidAt) : "", to.name, to.phone, to.address, to.city, to.state, to.pincode,
      o.items.map((i) => `${i.title}${i.variantLabel ? ` (${i.variantLabel})` : ""} x ${i.quantity}`).join("; "),
      rupees(o.subtotalPaise), rupees(o.discountPaise), rupees(o.shippingPaise), rupees(o.totalPaise), rupees(o.refundPaise), o.courier, o.trackingCode];
  });
  const head = ["Order", "Date", "Status", "Return", "Payment", "Paid on", "Name", "Mobile", "Address", "City", "State", "Pincode", "Items", "Items total", "Discount", "Delivery", "Total", "Refunded", "Courier", "Tracking number"];
  return toCsv([head, ...rows]);
}

// ---------- running low ----------

/** At this many or fewer, a seller is told. */
export const LOW_STOCK = 3;

/** Sizes and colours on sale that are nearly or fully sold out, emptiest first. */
export function lowStock(storeId: string, take = 6) {
  const where = { isActive: true, stock: { lte: LOW_STOCK }, product: { status: "ACTIVE" as const } };
  return withStore(storeId, async (tx) => ({
    count: await tx.variant.count({ where }),
    items: await tx.variant.findMany({
      where, orderBy: [{ stock: "asc" }, { id: "asc" }], take,
      select: { id: true, stock: true, size: true, colour: true, extra: true, product: { select: { id: true, title: true } } },
    }),
  }));
}
