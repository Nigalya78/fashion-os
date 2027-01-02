import { getDb, Prisma } from "@fashionos/db";
import { CatalogueError, rupeesToPaise } from "./catalogue";
import { emailReady, sendEmail } from "./email";
import { formatPaise } from "./money";
import { askRazorpay, findPaid, RazorpayError, type RazorpayKeys } from "./online-payment";
import { OrderError } from "./orders";
import { monthlyPrice } from "./plans";
import { change, PlatformError } from "./platform";
import { findMembership } from "./stores";

// The monthly fee, paid ahead into FashionOS's own Razorpay account. Nothing is taken by itself, and a
// shop is never closed by itself: sellers are reminded, staff see who is late and decide.

export const PAY_MONTHS = [1, 12] as const;
export const REMIND_DAYS = 7;
const DAY = 86_400_000;
/** How long an unfinished payment is still asked about. */
const OPEN_DAYS = 3;

function platformKeys(): RazorpayKeys | null {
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

/** Each month at the price that holds when it starts, so a founding price counts for exactly as long as promised. */
export function feeFor(store: Priced, months: number, now = new Date()): number {
  const start = startOf(store.paidUntil, now);
  return Array.from({ length: months }, (_, i) => monthlyPrice(store, addMonths(start, i))).reduce((a, b) => a + b, 0);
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
export async function startPlanPayment(userId: string, storeSlug: string, wanted: number) {
  const months = PAY_MONTHS.find((m) => m === wanted);
  if (!months) throw new OrderError("Choose how many months to pay for");
  const store = await ownedShop(userId, storeSlug);
  const keys = platformKeys();
  if (!keys) throw new OrderError("Paying online is not open yet. Please contact FashionOS.");
  const amountPaise = feeFor(store, months);
  if (!amountPaise) throw new OrderError("Your plan is free, so there is nothing to pay");
  const open = await getDb().planPayment.findFirst({
    where: { storeId: store.id, status: "CREATED", months, amountPaise, providerOrderId: { not: null }, createdAt: { gt: new Date(Date.now() - DAY) } },
    orderBy: { createdAt: "desc" },
  });
  let providerOrderId = open?.providerOrderId;
  if (!providerOrderId) {
    const made = await askRazorpay<{ id: string }>(keys, "/orders", { amount: amountPaise, currency: "INR", receipt: store.id, notes: { shop: store.slug, months: String(months) } });
    providerOrderId = made.id;
    await getDb().planPayment.create({ data: { storeId: store.id, months, amountPaise, providerOrderId } });
  }
  return { keyId: keys.keyId, providerOrderId, amountPaise, months };
}

/** Moves the paid time on, opens a new shop, and says from when to when. The shop's row must be locked. */
async function extend(tx: Prisma.TransactionClient, storeId: string, months: number, now: Date) {
  const { paidUntil, opensOnPayment } = await tx.store.findUniqueOrThrow({ where: { id: storeId }, select: { paidUntil: true, opensOnPayment: true } });
  const fromDate = startOf(paidUntil, now);
  const untilDate = addMonths(fromDate, months);
  await tx.store.update({ where: { id: storeId }, data: { paidUntil: untilDate, ...(opensOnPayment && { status: "ACTIVE", opensOnPayment: false }) } });
  return { fromDate, untilDate };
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
        await tx.planPayment.update({ where: { id: row.id }, data: await extend(tx, row.storeId, row.months, now) });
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
  return getDb().planPayment.findMany({ where: { storeId, status: "PAID" }, orderBy: { paidAt: "desc" }, take });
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
      lines: [late ? `The time you paid for ended on ${day}. Your shop is still open.` : `Your shop is paid until ${day}. Pay before then and nothing changes: no days are lost.`, `One month is ${formatPaise(fee)}.`],
      button: { label: "Pay for your plan", url: `${process.env.DASHBOARD_URL ?? "http://localhost:3001"}/${shop.slug}/plan` },
      key: `fee-${shop.id}-${shop.paidUntil!.getTime()}-${late ? "late" : "soon"}`,
    });
    if (done) sent++;
  }
  return sent;
}
