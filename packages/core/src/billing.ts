import { getDb, Prisma } from "@fashionos/db";
import { CatalogueError, rupeesToPaise } from "./catalogue";
import { emailReady, sendEmail } from "./email";
import { todayInIndia } from "./home-rules";
import { isId } from "./ids";
import { formatPaise } from "./money";
import { askRazorpay, findPaid, RazorpayError, sendBack, type RazorpayKeys } from "./online-payment";
import { OrderError } from "./orders";
import { monthlyPrice, type PlanSource } from "./plans";
import { change, PlatformError, requireStaff } from "./platform";
import { toCsv } from "./reports";
import { findMembership } from "./stores";

// The monthly fee, paid ahead into FashionOS's own Razorpay account. Nothing is taken by itself, and a
// shop is never closed by itself: sellers are reminded, staff see who is late and decide.

export const PAY_MONTHS = [1, 12] as const;
export const REMIND_DAYS = 7;
const DAY = 86_400_000;
/** How long an unfinished payment is still asked about. */
const OPEN_DAYS = 3;

export function platformKeys(): RazorpayKeys | null {
  const { BILLING_RAZORPAY_KEY_ID: keyId, BILLING_RAZORPAY_KEY_SECRET: keySecret } = process.env;
  return keyId && keySecret ? { keyId, keySecret } : null;
}
export const billingReady = () => !!platformKeys();

/** The same day some months on, or the last day of a shorter month. Counted in India's time. */
export function addMonths(from: Date, months: number): Date {
  const IST = 5.5 * 3_600_000;
  const day = new Date(from.getTime() + IST);
  const to = new Date(day);
  to.setUTCDate(1);
  to.setUTCMonth(to.getUTCMonth() + months);
  const last = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth() + 1, 0)).getUTCDate();
  to.setUTCDate(Math.min(day.getUTCDate(), last));
  return new Date(to.getTime() - IST);
}

interface Priced { plan: { pricePaise: number }; planOverrides: unknown; paidUntil: Date | null }
const startOf = (paidUntil: Date | null, now: Date) => (paidUntil && paidUntil > now ? paidUntil : now);

/** A year costs as much as this many months. */
export const YEAR_COSTS = 10;
/** Whole rupees, never more than promised. */
const forYear = (paise: number) => Math.floor((paise * YEAR_COSTS) / 12 / 100) * 100;

/** Each month at the price that holds when it starts, so a locked price counts for exactly as long as promised. A year has two months free. */
export function feeFor(store: Priced, months: number, now = new Date()): number {
  const start = startOf(store.paidUntil, now);
  const total = Array.from({ length: months }, (_, i) => monthlyPrice(store, addMonths(start, i))).reduce((a, b) => a + b, 0);
  return months === 12 ? forYear(total) : total;
}

export interface Upgrade { amountPaise: number; until: Date; /** A new month starts on the day of moving up. */ newMonth: boolean }

/**
 * Moving up now. In the last paid month it costs the difference between the two packs, and a full new month starts at once.
 * With more time left than that, it costs the difference for that time, with a year's discount for each whole year, and the date stays.
 */
export function upgradeOffer(store: Priced, to: { pricePaise: number }, now = new Date()): Upgrade | null {
  const more = to.pricePaise - monthlyPrice(store, now);
  if (!store.paidUntil || store.paidUntil <= now || more <= 0) return null;
  const month = addMonths(now, 1);
  if (store.paidUntil <= month) return { amountPaise: more, until: month, newMonth: true };
  const months = (store.paidUntil.getTime() - now.getTime()) / (DAY * 365) * 12;
  const paidFor = Math.floor(months / 12) * YEAR_COSTS + Math.min(YEAR_COSTS, months % 12);
  // Never less than a month's difference, which is what somebody with less time left pays.
  return { amountPaise: Math.max(more, Math.floor((more * paidFor) / 100) * 100), until: store.paidUntil, newMonth: false };
}

/** The packs a shop can choose from now, smallest first. While there is paid time left, only its own and bigger ones. */
export async function listPacks(store: Priced & PlanSource & { planId: string }, now = new Date()) {
  const plans = await getDb().plan.findMany({ where: { OR: [{ isPublic: true }, { id: store.planId }] }, orderBy: { pricePaise: "asc" } });
  const running = !!store.paidUntil && store.paidUntil > now;
  const mine = plans.find((p) => p.id === store.planId)!;
  return plans
    // An old pack that is no longer offered can be left, but not chosen.
    .filter((p) => p.isPublic || (running && p.id === mine.id) || plans.every((x) => !x.isPublic))
    .filter((p) => !running || p.id === mine.id || p.pricePaise > mine.pricePaise)
    .map((plan) => ({ plan, upgrade: running && plan.id !== mine.id ? upgradeOffer(store, plan, now) : null, as: plan.id === mine.id ? store : { ...store, plan, planOverrides: {} } }));
}

export type FeeState = "new" | "paid" | "soon" | "late";
export function feeState(paidUntil: Date | null, now = Date.now()): FeeState {
  if (!paidUntil) return "new";
  const left = paidUntil.getTime() - now;
  return left <= 0 ? "late" : left <= REMIND_DAYS * DAY ? "soon" : "paid";
}

/** A paused shop may pay too: that is often why it is paused. */
async function ownedShop(userId: string, storeSlug: string) {
  const membership = await findMembership(userId, storeSlug);
  if (membership?.role !== "OWNER") throw new OrderError("Only the owner can pay for the plan");
  return membership.store;
}

/** What the payment window needs. An unfinished payment for the same thing is used again. */
export async function startPlanPayment(userId: string, storeSlug: string, code: string, wanted: number) {
  const store = await ownedShop(userId, storeSlug);
  const keys = platformKeys();
  if (!keys) throw new OrderError("Paying online is not open yet. Please contact FashionOS.");
  const pack = (await listPacks(store)).find((p) => p.plan.code === code);
  const months = pack?.upgrade ? [0].find((m) => m === wanted) : PAY_MONTHS.find((m) => m === wanted);
  if (!pack || months === undefined) throw new OrderError("Choose a pack, and monthly or yearly");
  const planId = pack.plan.id;
  const amountPaise = pack.upgrade ? pack.upgrade.amountPaise : feeFor(pack.as, months);
  if (!amountPaise) throw new OrderError("Your plan is free, so there is nothing to pay");
  const open = await getDb().planPayment.findFirst({
    where: { storeId: store.id, status: "CREATED", planId, months, amountPaise, providerOrderId: { not: null }, createdAt: { gt: new Date(Date.now() - DAY) } },
    orderBy: { createdAt: "desc" },
  });
  let providerOrderId = open?.providerOrderId;
  if (!providerOrderId) {
    const made = await askRazorpay<{ id: string }>(keys, "/orders", { amount: amountPaise, currency: "INR", receipt: store.id, notes: { shop: store.slug, pack: code, months: String(months) } });
    providerOrderId = made.id;
    await getDb().planPayment.create({ data: { storeId: store.id, planId, months, amountPaise, providerOrderId } });
  }
  return { keyId: keys.keyId, providerOrderId, amountPaise, months, pack: pack.plan.name };
}

/** Moves the paid time on, opens a new shop, and says from when to when. The shop's row must be locked. */
async function extend(tx: Prisma.TransactionClient, storeId: string, months: number, now: Date, planId?: string | null) {
  const { paidUntil, opensOnPayment, planId: had, planOverrides, plan } = await tx.store.findUniqueOrThrow({
    where: { id: storeId }, select: { paidUntil: true, opensOnPayment: true, planId: true, planOverrides: true, plan: { select: { pricePaise: true } } },
  });
  const to = planId && planId !== had ? await tx.plan.findUniqueOrThrow({ where: { id: planId } }) : null;
  // A payment begun before moving up must not move the shop down again.
  const moves = to && !(paidUntil && paidUntil > now && to.pricePaise < plan.pricePaise);
  // A locked price belonged to the old pack. Extra room given by staff stays.
  const { lockedPricePaise: _, lockedUntil: __, ...room } = (planOverrides ?? {}) as Record<string, Prisma.InputJsonValue>;
  const fromDate = startOf(paidUntil, now);
  // Moving up starts a new month, unless more than that is paid already.
  const month = addMonths(now, 1);
  const untilDate = months ? addMonths(fromDate, months) : paidUntil && paidUntil > month ? paidUntil : month;
  await tx.store.update({ where: { id: storeId }, data: { paidUntil: untilDate, ...(moves && { planId: to.id, planOverrides: room }), ...(opensOnPayment && { status: "ACTIVE", opensOnPayment: false }) } });
  return { fromDate: months ? fromDate : now, untilDate };
}

/** Asks Razorpay about a shop's unfinished payments, or everybody's. Safe to repeat. Returns how many turned out paid. */
export async function settlePlanPayments(storeId?: string): Promise<number> {
  const keys = platformKeys();
  if (!keys) return 0;
  const open = await getDb().planPayment.findMany({
    where: { storeId, status: "CREATED", providerOrderId: { not: null }, createdAt: { gt: new Date(Date.now() - OPEN_DAYS * DAY) } },
    orderBy: { createdAt: "desc" }, take: storeId ? 5 : 200,
  });
  let settled = 0;
  for (const row of open) {
    try {
      const { paid } = await findPaid(keys, row.providerOrderId!, row.amountPaise);
      if (!paid) continue;
      await getDb().$transaction(async (tx) => {
        await tx.$executeRaw`SELECT 1 FROM "Store" WHERE "id" = ${row.storeId} FOR UPDATE`;
        const now = new Date();
        const { count } = await tx.planPayment.updateMany({ where: { id: row.id, status: "CREATED" }, data: { status: "PAID", providerPaymentId: paid.id, paidAt: now } });
        // Somebody else counted it a moment ago.
        if (!count) return;
        await tx.planPayment.update({ where: { id: row.id }, data: await extend(tx, row.storeId, row.months, now, row.planId) });
        settled++;
      });
    } catch (error) {
      if (!(error instanceof RazorpayError)) throw error;
      console.error(`Could not check plan payment ${row.id}:`, error.message);
    }
  }
  return settled;
}

/** Whether an online payment was started lately and never heard of again. */
export async function hasOpenPlanPayment(storeId: string): Promise<boolean> {
  return !!(await getDb().planPayment.findFirst({ where: { storeId, status: "CREATED", createdAt: { gt: new Date(Date.now() - OPEN_DAYS * DAY) } }, select: { id: true } }));
}

export function listPlanPayments(storeId: string, take = 12) {
  return getDb().planPayment.findMany({ where: { storeId, status: "PAID" }, orderBy: { paidAt: "desc" }, take, include: { plan: { select: { name: true } } } });
}

/** FashionOS staff write down money that came another way, or give free months. */
export async function addPlanMonths(actorId: string, storeId: string, input: { months: unknown; amount: unknown; note: unknown }) {
  const months = Number(input.months);
  if (!Number.isInteger(months) || months < 1 || months > 12) throw new PlatformError("Choose 1 to 12 months");
  const note = String(input.note ?? "").trim().slice(0, 200);
  if (!note) throw new PlatformError("Write how it was paid, or why it is free");
  let amountPaise = 0;
  try {
    amountPaise = rupeesToPaise(String(input.amount ?? "").trim() || "0");
  } catch (error) {
    throw error instanceof CatalogueError ? new PlatformError(error.message) : error;
  }
  await change(actorId, storeId, "store.fee", async (_, tx) => {
    const now = new Date();
    const time = await extend(tx, storeId, months, now);
    await tx.planPayment.create({ data: { storeId, months, amountPaise, note, status: "PAID", paidAt: now, ...time } });
    return { data: {}, log: { months, amount: formatPaise(amountPaise), until: time.untilDate.toISOString(), note } };
  });
}

/** Once a day: emails owners a week before the paid time ends, and on the day it has. */
export async function remindAboutFees(now = Date.now()): Promise<number> {
  if (!emailReady()) return 0;
  const between = (from: number, to: number) => ({ paidUntil: { gte: new Date(now + from * DAY), lt: new Date(now + to * DAY) } });
  const shops = await getDb().store.findMany({
    where: { OR: [between(REMIND_DAYS - 1, REMIND_DAYS), between(-1, 0)] },
    select: { id: true, name: true, slug: true, paidUntil: true, planOverrides: true, plan: { select: { pricePaise: true } }, memberships: { where: { role: "OWNER" }, select: { user: { select: { email: true } } }, take: 1 } },
  });
  let sent = 0;
  for (const shop of shops) {
    const to = shop.memberships[0]?.user.email;
    const fee = feeFor(shop, 1);
    if (!to || !fee) continue;
    const day = shop.paidUntil!.toLocaleDateString("en-IN", { dateStyle: "long", timeZone: "Asia/Kolkata" });
    const late = shop.paidUntil!.getTime() <= now;
    const done = await sendEmail({
      to, subject: late ? `The monthly fee for ${shop.name} is due` : `${shop.name} is paid until ${day}`,
      lines: [late ? `The time you paid for ended on ${day}. Your shop is still open.` : `Your shop is paid until ${day}. Pay before then and nothing changes: no days are lost.`, `One month is ${formatPaise(fee)}. A year is ${formatPaise(feeFor(shop, 12))}, which is two months free.`],
      button: { label: "Pay for your plan", url: `${process.env.DASHBOARD_URL ?? "http://localhost:3001"}/${shop.slug}/plan` },
      key: `fee-${shop.id}-${shop.paidUntil!.getTime()}-${late ? "late" : "soon"}`,
    });
    if (done) sent++;
  }
  return sent;
}

// ---------- for FashionOS staff ----------

/** What the shops open now pay a month, added up by the database. Locked prices count while they hold, as in monthlyPrice. */
export async function expectedMonthly(): Promise<number> {
  const [row] = await getDb().$queryRaw<{ paise: bigint | null }[]>`
    SELECT sum(CASE WHEN jsonb_typeof(s."planOverrides"->'lockedPricePaise') = 'number' AND (s."planOverrides"->>'lockedUntil')::timestamptz > now()
      THEN (s."planOverrides"->>'lockedPricePaise')::numeric ELSE p."pricePaise" END)::bigint AS paise
    FROM "Store" s JOIN "Plan" p ON p."id" = s."planId" WHERE s."status" = 'ACTIVE'`;
  return Number(row?.paise ?? 0);
}

/** Corrects until when a shop has paid, to the end of that day in India. No money is written down. */
export async function setPaidUntil(actorId: string, storeId: string, input: { day: unknown; reason: unknown }, now = Date.now()) {
  const day = String(input.day ?? "");
  const until = /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T23:59:59+05:30`) : new Date(NaN);
  if (Number.isNaN(until.getTime()) || Math.abs(until.getTime() - now) > 3 * 366 * DAY) throw new PlatformError("Choose a day within three years");
  const reason = String(input.reason ?? "").trim().slice(0, 200);
  if (!reason) throw new PlatformError("Write why");
  await change(actorId, storeId, "store.paid_until", async (_, tx) => {
    const had = await tx.store.findUniqueOrThrow({ where: { id: storeId }, select: { paidUntil: true, opensOnPayment: true } });
    if (had.opensOnPayment) throw new PlatformError("This shop is not open yet. Add months instead, and it opens.");
    return { data: { paidUntil: until }, log: { from: had.paidUntil?.toISOString() ?? "", until: until.toISOString(), reason } };
  });
}

/**
 * Sends a plan payment back in full. The time it paid for is taken off, which only works for the newest time.
 * Moving up cannot be undone that way, so then only the money goes back. Pressing it again finishes a refund that did not go through.
 */
export async function refundPlanPayment(actorId: string, paymentId: string, given: unknown) {
  const db = getDb();
  await requireStaff(db, actorId);
  const row = isId(paymentId) ? await db.planPayment.findUnique({ where: { id: paymentId } }) : null;
  if (!row?.providerPaymentId || (row.status !== "PAID" && row.status !== "FAILED")) throw new PlatformError("There is nothing to send back for this payment");
  const keys = platformKeys();
  if (!keys) throw new PlatformError("Razorpay is not set up");
  if (row.status === "PAID") {
    const reason = String(given ?? "").trim().slice(0, 200);
    if (!reason) throw new PlatformError("Write why");
    await change(actorId, row.storeId, "store.fee_back", async (_, tx) => {
      const { paidUntil } = await tx.store.findUniqueOrThrow({ where: { id: row.storeId }, select: { paidUntil: true } });
      if (row.months && paidUntil?.getTime() !== row.untilDate?.getTime()) throw new PlatformError("The shop's time has changed since. Send back the newest payment first, or correct the date.");
      const { count } = await tx.planPayment.updateMany({ where: { id: row.id, status: "PAID" }, data: { status: "FAILED", note: reason } });
      if (!count) throw new PlatformError("Somebody else has changed this payment. Reload the page.");
      return { data: row.months ? { paidUntil: row.fromDate } : {}, log: { amount: formatPaise(row.amountPaise), reason } };
    });
  }
  try {
    await sendBack(keys, row.providerPaymentId, row.amountPaise);
  } catch (error) {
    if (!(error instanceof RazorpayError)) throw error;
    console.error(`Could not send back plan payment ${row.id}:`, error.message);
    throw new PlatformError("The money could not be sent back just now. Press Send money back again in a few minutes.");
  }
  await db.planPayment.updateMany({ where: { id: row.id, status: "FAILED" }, data: { status: "REFUNDED" } });
}

/** Plan payments whose money still has to go back. */
export const countRefundsDue = () => getDb().planPayment.count({ where: { status: "FAILED" } });

export interface MonthBar { key: string; count: number; paise: number }

/** What came in, month by month up to this one, in India's time. Months without a payment are zero. */
export async function incomeByMonth(months = 12, now = new Date()): Promise<MonthBar[]> {
  const india = new Date(now.getTime() + 5.5 * 3_600_000);
  const keys = Array.from({ length: months }, (_, i) => new Date(Date.UTC(india.getUTCFullYear(), india.getUTCMonth() - (months - 1) + i, 1)).toISOString().slice(0, 7));
  const from = new Date(Date.parse(`${keys[0]}-01T00:00:00+05:30`));
  const rows = await getDb().$queryRaw<{ key: string; count: number; paise: bigint }[]>`
    SELECT left(("paidAt" + interval '330 minutes')::date::text, 7) AS key, count(*)::int AS count, sum("amountPaise")::bigint AS paise
    FROM "PlanPayment" WHERE status = 'PAID' AND "amountPaise" > 0 AND "paidAt" >= ${from} GROUP BY 1`;
  const found = new Map(rows.map((r) => [r.key, r]));
  return keys.map((key) => ({ key, count: found.get(key)?.count ?? 0, paise: Number(found.get(key)?.paise ?? 0) }));
}

/** Every payment that arrived, newest first, as a file for Excel. */
export async function planPaymentsCsv(): Promise<string> {
  const rows = await getDb().planPayment.findMany({ where: { status: "PAID" }, orderBy: { paidAt: "desc" }, take: 10_000, include: { store: { select: { name: true, slug: true } }, plan: { select: { name: true } } } });
  const head = ["Date", "Shop", "Web address", "Pack", "Months", "Amount", "Paid until", "Razorpay payment", "Note"];
  const lines = rows.map((p) => [todayInIndia(p.paidAt!), p.store.name, p.store.slug, p.plan?.name ?? "", p.months, (p.amountPaise / 100).toFixed(2), p.untilDate ? todayInIndia(p.untilDate) : "", p.providerPaymentId ?? "", p.note]);
  return toCsv([head, ...lines]);
}

/** Every shop with its owner and what it pays, newest first, as a file for Excel. */
export async function shopsCsv(): Promise<string> {
  const rows = await getDb().store.findMany({
    orderBy: { createdAt: "desc" }, take: 10_000,
    select: {
      name: true, slug: true, domain: true, status: true, opensOnPayment: true, createdAt: true, paidUntil: true, planOverrides: true, plan: { select: { name: true, pricePaise: true } },
      memberships: { where: { role: "OWNER" }, take: 1, select: { user: { select: { name: true, email: true } } } },
    },
  });
  const head = ["Shop", "Web address", "Own domain", "Owner", "Email", "Pack", "A month", "State", "Opened", "Paid until"];
  return toCsv([head, ...rows.map((r) => {
    const owner = r.memberships[0]?.user;
    return [r.name, r.slug, r.domain, owner?.name ?? "", owner?.email ?? "", r.plan.name, (monthlyPrice(r) / 100).toFixed(2), r.opensOnPayment ? "Waiting to pay" : { ACTIVE: "Active", READ_ONLY: "Read-only", PAUSED: "Paused" }[r.status], todayInIndia(r.createdAt), r.paidUntil ? todayInIndia(r.paidUntil) : ""];
  })]);
}
