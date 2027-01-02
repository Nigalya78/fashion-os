import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";
import { getDb, withStore, type Tx } from "@fashionos/db";
import { isId } from "./ids";
import { mailOrder } from "./order-mail";
import { changePayment, getOrder, lockOrders, moveOrder, OrderError } from "./orders";
import { findMembership } from "./stores";

// Razorpay with each shop's own keys. Whether an order is paid is always asked from Razorpay's
// server: what a browser or a webhook says only makes us ask.

/** How long the items are kept aside for somebody who has not paid. */
export const PAY_MINUTES = 30;
/** Razorpay takes nothing below one rupee. */
export const MIN_ONLINE_PAISE = 100;
/** After this many days a payment that was begun has arrived or never will. */
const SETTLED_DAYS = 3;

export class RazorpayError extends Error {
  /** No status means there was no answer. */
  constructor(message: string, readonly status = 0) {
    super(message);
  }
}

// ---------- the shop's keys ----------

interface Secrets { keySecret: string; webhookSecret: string }
interface Account extends Secrets { keyId: string }
export type RazorpayKeys = Pick<Account, "keyId" | "keySecret">;

function encryptionKey() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set");
  return Buffer.from(hkdfSync("sha256", secret, "", "fashionos payment keys", 32));
}

/** Tied to the shop, so one shop's stored keys cannot be read as another's. */
export function sealSecrets(storeId: string, secrets: Secrets): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv).setAAD(Buffer.from(storeId));
  const body = Buffer.concat([cipher.update(JSON.stringify(secrets), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

export function openSecrets(storeId: string, sealed: string): Secrets {
  const bytes = Buffer.from(sealed, "base64");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), bytes.subarray(0, 12)).setAAD(Buffer.from(storeId));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8"));
}

async function readAccount(tx: Tx, storeId: string): Promise<Account | null> {
  const row = await tx.paymentAccount.findUnique({ where: { storeId } });
  return row && { keyId: row.publicKeyId, ...openSecrets(storeId, row.encryptedSecret) };
}

export async function askRazorpay<T>({ keyId, keySecret }: RazorpayKeys, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  const response = await fetch(`${process.env.RAZORPAY_API_URL || "https://api.razorpay.com"}/v1${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`, ...(body ? { "Content-Type": "application/json" } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  }).catch(() => null);
  if (!response) throw new RazorpayError("Razorpay did not answer");
  const answer = await response.json().catch(() => null);
  if (!response.ok) throw new RazorpayError(String(answer?.error?.description ?? `Razorpay answered ${response.status}`).slice(0, 200), response.status);
  return answer as T;
}

async function ownShop(userId: string, storeSlug: string) {
  const membership = await findMembership(userId, storeSlug);
  if (!membership || membership.role !== "OWNER" || membership.store.status !== "ACTIVE") throw new OrderError("Only the owner can change this");
  return membership.store;
}

/** Saved only after Razorpay has accepted them. */
export async function connectRazorpay(userId: string, storeSlug: string, input: { keyId: string; keySecret: string }) {
  const store = await ownShop(userId, storeSlug);
  const [keyId, keySecret] = [input.keyId.trim(), input.keySecret.trim()];
  if (!/^rzp_(test|live)_[A-Za-z0-9]{8,40}$/.test(keyId)) throw new OrderError("That is not a Razorpay Key ID. It starts with rzp_live_ or rzp_test_.", "keyId");
  if (!/^[A-Za-z0-9]{10,80}$/.test(keySecret)) throw new OrderError("Copy the whole Key Secret from Razorpay", "keySecret");
  try {
    await askRazorpay({ keyId, keySecret }, "/orders?count=1");
  } catch (error) {
    if (!(error instanceof RazorpayError)) throw error;
    if (error.status === 401) throw new OrderError("Razorpay does not accept these keys. Copy both again.", "keySecret");
    throw new OrderError("Could not reach Razorpay. Try again in a minute.");
  }
  // Somebody may be paying with the keys in use now. New keys of the same account can see that payment; another account's cannot.
  const paying = await withStore(store.id, (tx) => tx.payment.findFirst({ where: { status: "CREATED", providerOrderId: { not: null }, order: { status: "PENDING_PAYMENT" } }, orderBy: { createdAt: "desc" } }));
  if (paying) {
    await askRazorpay({ keyId, keySecret }, `/orders/${encodeURIComponent(paying.providerOrderId!)}`).catch((error) => {
      if (!(error instanceof RazorpayError)) throw error;
      throw new OrderError(`These keys are from another Razorpay account, and somebody is paying with the old one. Try again in ${PAY_MINUTES} minutes, or cancel the orders waiting for payment first.`, "keyId");
    });
  }
  await withStore(store.id, async (tx) => {
    const before = await readAccount(tx, store.id).catch(() => null);
    const encryptedSecret = sealSecrets(store.id, { keySecret, webhookSecret: before?.webhookSecret ?? randomBytes(24).toString("base64url") });
    await tx.paymentAccount.upsert({ where: { storeId: store.id }, create: { storeId: store.id, publicKeyId: keyId, encryptedSecret }, update: { publicKeyId: keyId, encryptedSecret } });
    await changePayment(tx, store.id, { razorpay: keyId });
  });
}

export async function disconnectRazorpay(userId: string, storeSlug: string) {
  const store = await ownShop(userId, storeSlug);
  await withStore(store.id, async (tx) => {
    await lockOrders(tx, store.id);
    if (await tx.order.count({ where: { status: "PENDING_PAYMENT", paymentMethod: "RAZORPAY" } })) {
      throw new OrderError(`Somebody is paying right now. Try again in ${PAY_MINUTES} minutes.`);
    }
    await tx.paymentAccount.deleteMany({ where: { storeId: store.id } });
    await changePayment(tx, store.id, { razorpay: "" });
  });
}

/** What the owner copies into Razorpay, so it can tell the shop about payments. */
export async function getWebhookSecret(userId: string, storeSlug: string): Promise<string | null> {
  const store = await ownShop(userId, storeSlug);
  const account = await withStore(store.id, (tx) => readAccount(tx, store.id)).catch(() => null);
  return account?.webhookSecret ?? null;
}

// ---------- paying ----------

const payBy = (createdAt: Date) => createdAt.getTime() + PAY_MINUTES * 60_000;

/** What the payment window needs. Opening it twice uses the same Razorpay order, so nobody pays twice. */
export async function startOnlinePayment(storeId: string, orderId: string) {
  const read = (tx: Tx) => tx.order.findFirst({ where: { id: orderId, paymentMethod: "RAZORPAY", status: "PENDING_PAYMENT" }, include: { payments: true } });
  const [order, account] = await withStore(storeId, async (tx) => [await read(tx), await readAccount(tx, storeId)] as const);
  if (!order) throw new OrderError("This order is not waiting for payment");
  const seconds = Math.floor((payBy(order.createdAt) - Date.now()) / 1000);
  if (seconds < 60) throw new OrderError("The time to pay for this order is over. Please order again.");
  if (!account) throw new OrderError("This shop cannot take online payment right now. Please contact the shop.");
  let providerOrderId = order.payments[0]?.providerOrderId;
  if (!providerOrderId) {
    const made = await askRazorpay<{ id: string }>(account, "/orders", { amount: order.totalPaise, currency: "INR", receipt: order.id, notes: { order: String(order.number) } });
    providerOrderId = await withStore(storeId, async (tx) => {
      await lockOrders(tx, storeId);
      const now = await read(tx);
      if (!now) throw new OrderError("This order is not waiting for payment");
      // Another tab was faster: its Razorpay order is the one to pay.
      if (now.payments[0]?.providerOrderId) return now.payments[0].providerOrderId;
      await tx.payment.create({ data: { storeId, orderId, amountPaise: order.totalPaise, providerOrderId: made.id } });
      return made.id;
    });
  }
  return { keyId: account.keyId, providerOrderId, amountPaise: order.totalPaise, number: order.number, seconds, address: order.shippingAddress as Record<string, string> };
}

interface RemotePayment { id: string; amount: number; currency: string; status: string }

/** The payment that settled a Razorpay order in full, if there is one. */
export async function findPaid(keys: RazorpayKeys, providerOrderId: string, amountPaise: number, takeHeld = true) {
  const { items } = await askRazorpay<{ items: RemotePayment[] }>(keys, `/orders/${encodeURIComponent(providerOrderId)}/payments`);
  const right = items.filter((p) => p.amount === amountPaise && p.currency === "INR");
  let paid = right.find((p) => p.status === "captured");
  const held = right.find((p) => p.status === "authorized");
  // Accounts set to take payments by hand.
  if (!paid && held && takeHeld) {
    paid = await askRazorpay<RemotePayment>(keys, `/payments/${encodeURIComponent(held.id)}/capture`, { amount: held.amount, currency: "INR" });
  }
  return { paid: paid?.status === "captured" ? paid : undefined, trying: items.some((p) => p.status === "created") };
}

/** Sends a whole payment back. Safe to repeat: what went back already is not sent twice. */
export async function sendBack(keys: RazorpayKeys, paymentId: string, amountPaise: number) {
  const path = `/payments/${encodeURIComponent(paymentId)}`;
  const { amount_refunded: back = 0 } = await askRazorpay<{ amount_refunded?: number }>(keys, path);
  if (back < amountPaise) await askRazorpay(keys, `${path}/refund`, { amount: amountPaise - back });
}

/** Asks Razorpay about an order and records what it says. "trying" means a payment is on its way. Safe to repeat. */
export async function settleOnlineOrder(storeId: string, orderId: string): Promise<"paid" | "trying" | "unpaid"> {
  const [order, account] = await withStore(storeId, async (tx) => [
    await tx.order.findFirst({ where: { id: orderId, paymentMethod: "RAZORPAY" }, include: { payments: true } }), await readAccount(tx, storeId),
  ] as const);
  const payment = order?.payments[0];
  if (!order || !payment?.providerOrderId) return "unpaid";
  if (payment.status === "PAID") return "paid";
  if (payment.closedAt) return "unpaid";
  if (!account) throw new RazorpayError("This shop has no Razorpay keys", 401);

  // For a cancelled order a held payment is left alone, and Razorpay sends it back.
  const { paid, trying } = await findPaid(account, payment.providerOrderId, payment.amountPaise, order.status !== "CANCELLED");
  if (!paid) {
    if (trying) return "trying";
    // Nothing can arrive any more, so this was the last time to ask.
    if (order.status === "CANCELLED" && Date.now() - order.createdAt.getTime() > SETTLED_DAYS * 86_400_000) {
      await withStore(storeId, (tx) => tx.payment.updateMany({ where: { id: payment.id, status: "CREATED" }, data: { closedAt: new Date() } }));
    }
    return "unpaid";
  }

  const providerPaymentId = paid.id;
  await withStore(storeId, async (tx) => {
    await lockOrders(tx, storeId);
    await tx.payment.updateMany({ where: { id: payment.id }, data: { status: "PAID", providerPaymentId } });
    const paidAt = new Date();
    await tx.order.updateMany({ where: { id: orderId, status: "PENDING_PAYMENT" }, data: { status: "CONFIRMED", paidAt } });
    // Paid after it was cancelled: the date makes it show up as money to send back.
    await tx.order.updateMany({ where: { id: orderId, paidAt: null }, data: { paidAt } });
  });
  // Here, because a payment can be noticed from many places and in some of them nobody is looking.
  await mailOrder(storeId, orderId);
  return "paid";
}

/** Puts back what nobody paid for in time. An order Razorpay cannot be asked about is kept for the next round. */
export async function expireUnpaid(storeId: string, now = Date.now()): Promise<number> {
  const seen: string[] = [];
  let cancelled = 0;
  let silent = 0;
  // Page by page, so orders that cannot be checked do not hold up the ones behind them.
  for (let page = 0; page < 5; page++) {
    const late = await withStore(storeId, (tx) => tx.order.findMany({
      where: { status: "PENDING_PAYMENT", paymentMethod: "RAZORPAY", createdAt: { lt: new Date(now - PAY_MINUTES * 60_000) }, id: { notIn: seen } },
      select: { id: true, createdAt: true, payments: { select: { id: true }, take: 1 } }, orderBy: { createdAt: "asc" }, take: 20,
    }));
    for (const { id, createdAt, payments } of late) {
      seen.push(id);
      // Razorpay is not answering: only what was never begun there can still be closed.
      if (silent >= 3 && payments.length) continue;
      try {
        const state = await settleOnlineOrder(storeId, id);
        // A UPI request can stay open a while after the window has closed.
        if (state === "paid" || (state === "trying" && now - payBy(createdAt) < 60 * 60_000)) continue;
        await withStore(storeId, async (tx) => {
          await lockOrders(tx, storeId);
          await moveOrder(tx, id, "CANCELLED", (from) => from === "PENDING_PAYMENT");
        });
        cancelled++;
      } catch (error) {
        if (!(error instanceof RazorpayError || error instanceof OrderError)) throw error;
        if (error instanceof RazorpayError && !error.status) silent++;
        console.error(`Could not close unpaid order ${id}:`, error.message);
      }
    }
    if (late.length < 20) break;
  }
  return cancelled;
}

/** For a scheduled job: every shop that takes online payment. One shop's trouble does not stop the others. */
export async function expireAllUnpaid(): Promise<number> {
  const stores = await getDb().$queryRaw<{ id: string }[]>`SELECT id FROM "Store" WHERE payment->>'razorpay' <> ''`;
  let total = 0;
  for (const { id } of stores) {
    total += await expireUnpaid(id).catch((error) => {
      console.error(`Could not close the unpaid orders of shop ${id}:`, error instanceof Error ? error.message : error);
      return 0;
    });
  }
  return total;
}

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Razorpay telling us about a payment. False when it is not really from Razorpay. */
export async function readRazorpayWebhook(storeId: string, body: string, signature: string): Promise<boolean> {
  const account = await withStore(storeId, (tx) => readAccount(tx, storeId));
  if (!account || !/^[a-f0-9]{64}$/.test(signature)) return false;
  if (!same(createHmac("sha256", account.webhookSecret).update(body).digest("hex"), signature)) return false;
  let providerOrderId: unknown;
  try {
    providerOrderId = JSON.parse(body)?.payload?.payment?.entity?.order_id;
  } catch {
    return true;
  }
  if (typeof providerOrderId !== "string") return true;
  const payment = await withStore(storeId, (tx) => tx.payment.findFirst({ where: { providerOrderId }, select: { orderId: true } }));
  // Razorpay sends again when this throws.
  if (payment) await settleOnlineOrder(storeId, payment.orderId);
  return true;
}

// ---------- sending money back ----------

interface Refund { id: string; status?: string }
const refundState = ({ status }: Refund) => (status === "processed" || status === "failed" ? status : "pending");

/** Once per order, for a cancelled one that was paid online. Again only when Razorpay says the first one failed. */
export async function refundOrder(userId: string, storeSlug: string, orderId: string, amountPaise: number) {
  if (!isId(orderId)) throw new OrderError("Reload the page and try again");
  const membership = await findMembership(userId, storeSlug);
  if (!membership || membership.role === "STAFF" || membership.store.status === "PAUSED") throw new OrderError("Only the owner or a manager can send money back");
  const { storeId } = membership;
  const [payment, account, before] = await withStore(storeId, async (tx) => {
    await lockOrders(tx, storeId);
    const order = await tx.order.findFirst({ where: { id: orderId, status: "CANCELLED", paymentMethod: "RAZORPAY" }, include: { payments: { where: { status: "PAID" } } } });
    const paid = order?.payments[0];
    if (!order || !paid?.providerPaymentId) throw new OrderError("There is no online payment to send back for this order");
    if (order.refundRef && order.refundStatus !== "failed") throw new OrderError("The money for this order was already sent back");
    if (!Number.isInteger(amountPaise) || amountPaise < MIN_ONLINE_PAISE || amountPaise > paid.amountPaise) throw new OrderError("Enter an amount from ₹1 up to what was paid", "amount");
    // Written down before asking: if the answer is lost, a second try can only ask for the same amount.
    if (order.refundPaise && order.refundPaise !== amountPaise) throw new OrderError("The first try may have gone through. Try again with the same amount.", "amount");
    await tx.order.update({ where: { id: orderId }, data: { refundPaise: amountPaise } });
    return [paid, await readAccount(tx, storeId), order] as const;
  });
  if (!account) throw new OrderError("Connect Razorpay again first, or send the money from your Razorpay dashboard");
  try {
    const refund = await askRazorpay<Refund>(account, `/payments/${encodeURIComponent(payment.providerPaymentId!)}/refund`, { amount: amountPaise }, { "X-Refund-Idempotency": `refund-${payment.id}${before.refundRef && `-${before.refundRef}`}` });
    await noteRefund(storeId, orderId, refund);
  } catch (error) {
    if (!(error instanceof RazorpayError)) throw error;
    // A clear no. 409 means the first try is still running.
    if (error.status >= 400 && error.status < 500 && error.status !== 409) {
      // Said to an earlier try without an answer, that one may still have gone through, so its amount is kept.
      if (before.refundPaise) throw new OrderError(`Razorpay could not send it: ${error.message}. An earlier try may have gone through, so look in your Razorpay dashboard first.`);
      await withStore(storeId, (tx) => tx.order.updateMany({ where: { id: orderId, refundRef: before.refundRef }, data: { refundPaise: 0 } }));
      throw new OrderError(`Razorpay could not send it: ${error.message}`);
    }
    throw new OrderError("Razorpay did not answer. Try again in a minute with the same amount.");
  }
}

/** A failed refund sent nothing, so the amount is free to choose again. */
const noteRefund = (storeId: string, orderId: string, refund: Refund) => withStore(storeId, (tx) =>
  tx.order.update({ where: { id: orderId }, data: { refundRef: refund.id, refundStatus: refundState(refund), ...(refundState(refund) === "failed" && { refundPaise: 0 }) } }));

/** Asks how a refund that was on its way has ended. */
async function checkRefund(storeId: string, orderId: string, refundRef: string) {
  const [payment, account] = await withStore(storeId, async (tx) => [await tx.payment.findFirst({ where: { orderId, status: "PAID" } }), await readAccount(tx, storeId)] as const);
  if (!account || !payment?.providerPaymentId) return;
  const refund = await askRazorpay<Refund>(account, `/payments/${encodeURIComponent(payment.providerPaymentId)}/refunds/${encodeURIComponent(refundRef)}`);
  if (refundState(refund) !== "pending") await noteRefund(storeId, orderId, { ...refund, id: refundRef });
}

/** An order with its payment checked first, so paying and coming back always shows the truth. */
export async function getFreshOrder(storeId: string, orderId: string) {
  const order = await getOrder(storeId, orderId);
  if (!order || order.paymentMethod !== "RAZORPAY") return order;
  const check = order.refundStatus === "pending" ? checkRefund(storeId, orderId, order.refundRef)
    : !order.paidAt && (order.status === "PENDING_PAYMENT" || order.status === "CANCELLED") ? settleOnlineOrder(storeId, orderId) : null;
  if (!check) return order;
  await check.catch((error) => console.error(`Could not check the payment of order ${orderId}:`, error instanceof Error ? error.message : error));
  return getOrder(storeId, orderId);
}
