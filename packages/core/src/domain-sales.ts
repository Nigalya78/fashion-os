import { getDb, type DomainOrder } from "@fashionos/db";
import { z } from "zod";
import { billingReady, platformKeys } from "./billing";
import { CatalogueError, rupeesToPaise } from "./catalogue";
import { attachDomain, domainsReady, look, shopForDomain, takeOff } from "./domains";
import { emailReady, sendEmail } from "./email";
import { isId } from "./ids";
import { formatPaise } from "./money";
import { askRazorpay, findPaid, RazorpayError, type RazorpayKeys } from "./online-payment";
import { OrderError } from "./orders";
import { PlatformError, requireStaff } from "./platform";
import { getPlatformSettings } from "./support";
import { addressSchema } from "./validation";

// Domain names that FashionOS buys at Hostinger for a shop. The seller always pays first, staff press the
// buy button at Hostinger themselves, and then we set the records and connect the name.

/** India's tax, which Hostinger adds to the prices in its list. */
const TAX = 1.18;
const DAY = 86_400_000;
/** How long an unfinished payment is still asked about. */
const OPEN_DAYS = 3;
export const RENEW_DAYS = 30;

const hostingerToken = () => process.env.HOSTINGER_API_TOKEN;
/** Selling needs Hostinger for prices, Razorpay for the money and Vercel to connect the name. */
export const domainSalesReady = () => !!hostingerToken() && billingReady() && domainsReady();

class HostingerError extends Error {}

async function ask<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(new URL(path, process.env.HOSTINGER_API_URL || "https://developers.hostinger.com"), {
    method, headers: { Authorization: `Bearer ${hostingerToken()}`, Accept: "application/json", "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!response) throw new HostingerError("Hostinger did not answer");
  const answer = await response.json().catch(() => null);
  if (!response.ok) throw new HostingerError(String(answer?.message ?? answer?.error ?? `Hostinger answered ${response.status}`).slice(0, 200));
  return answer as T;
}

/** Hostinger's trouble in words for a seller; the reason goes to the log. */
function sellerWords(error: unknown): unknown {
  if (!(error instanceof HostingerError)) return error;
  console.error("Could not ask Hostinger:", error.message);
  return new OrderError("We cannot look up domain names right now. Try again in a few minutes.");
}

// ---------- what is on sale ----------

export interface DomainSales { feePaise: number; endings: string[] }

const endingsOf = (text: string) => [...new Set(text.toLowerCase().split(/[\s,]+/).map((e) => e.replace(/^\./, "")).filter(Boolean))];

export async function getDomainSales(): Promise<DomainSales> {
  const saved = await getDb().platformSettings.findUnique({ where: { id: "main" }, select: { domainFeePaise: true, domainEndings: true } });
  return { feePaise: saved?.domainFeePaise ?? 25_000, endings: endingsOf(saved?.domainEndings ?? "com,in") };
}

export async function saveDomainSales(actorId: string, input: { fee: unknown; endings: unknown }) {
  let domainFeePaise = 0;
  try {
    domainFeePaise = rupeesToPaise(String(input.fee ?? "").trim() || "0");
  } catch (error) {
    throw error instanceof CatalogueError ? new PlatformError(error.message) : error;
  }
  if (domainFeePaise > 1_000_000) throw new PlatformError("The fee can be ₹10,000 at most");
  const endings = endingsOf(String(input.endings ?? ""));
  if (endings.length > 8) throw new PlatformError("Use at most 8 endings");
  const wrong = endings.find((e) => !/^[a-z]{2,20}(\.[a-z]{2,20})?$/.test(e));
  if (wrong) throw new PlatformError(`"${wrong.slice(0, 30)}" is not an ending such as com or in`);
  const data = { domainFeePaise, domainEndings: endings.join(",") };
  const contact = await getPlatformSettings();
  await getDb().$transaction(async (tx) => {
    await requireStaff(tx, actorId);
    await tx.platformSettings.upsert({ where: { id: "main" }, create: { ...contact, ...data }, update: data });
    await tx.auditLog.create({ data: { actorId, action: "settings.domains", data } });
  });
}

interface CatalogItem { name: string; prices: { currency: string; price: number; first_period_price: number; period: number; period_unit: string }[] }
/** Hostinger's own yearly prices in paise, before tax. */
interface ListPrice { first: number; renew: number }

// The list changes rarely and is the same for everybody.
const KEEP = 3_600_000;
const priceList = new Map<string, { at: number; price: ListPrice | null }>();
/** For tests. */
export const forgetDomainPrices = () => priceList.clear();

async function listPrice(ending: string): Promise<ListPrice | null> {
  const known = priceList.get(ending);
  if (known && Date.now() - known.at < KEEP) return known.price;
  const items = await ask<CatalogItem[]>(`/api/billing/v1/catalog?category=DOMAIN&name=${encodeURIComponent(`.${ending.toUpperCase()}*`)}`);
  // The search for .COM also brings .COM.AU and the like.
  const item = items.find((i) => i.name.trim().toLowerCase().split(/\s/)[0] === `.${ending}`);
  const year = item?.prices.find((p) => p.currency === "INR" && ((p.period_unit === "year" && p.period === 1) || (p.period_unit === "month" && p.period === 12)));
  // Without a full price in rupees it is not sold, rather than sold at a loss.
  const price = year && year.price > 0 && year.first_period_price > 0 ? { first: year.first_period_price, renew: year.price } : null;
  if (!price) console.error(`Hostinger gives no yearly price in rupees for .${ending}`);
  priceList.set(ending, { at: Date.now(), price });
  return price;
}

const withTax = (paise: number) => Math.ceil(paise * TAX);
/** Whole rupees, never less than what it costs us. */
const sellAt = (paise: number, feePaise: number) => Math.ceil((withTax(paise) + feePaise) / 100) * 100;

export interface DomainOffer { hostname: string; firstPaise: number; renewPaise: number; costPaise: number }

const splitName = (hostname: string) => {
  const dot = hostname.indexOf(".");
  return { label: hostname.slice(0, dot), ending: hostname.slice(dot + 1) };
};

async function offerFor(hostname: string, sales: DomainSales): Promise<DomainOffer | null> {
  const { ending } = splitName(hostname);
  const price = sales.endings.includes(ending) ? await listPrice(ending) : null;
  return price && { hostname, firstPaise: sellAt(price.first, sales.feePaise), renewPaise: sellAt(price.renew, sales.feePaise), costPaise: withTax(price.first) };
}

interface Found { domain: string | null; is_available: boolean; is_alternative: boolean; is_premium?: boolean }
const freeToBuy = (found: Found) => !!found.domain && found.is_available && !found.is_premium;

/** What was typed, as the part before the ending, and the ending if one on sale was given. */
function readSearch(given: string, endings: string[]) {
  let text = given.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
  // The longest first, so co.in is not read as in.
  const ending = [...endings].sort((a, b) => b.length - a.length).find((e) => text.endsWith(`.${e}`));
  if (ending) text = text.slice(0, -(ending.length + 1));
  else if (/\.[a-z.]+$/.test(text)) throw new OrderError(`We can get names ending in ${endings.map((e) => `.${e}`).join(" or ")}`, "q");
  const label = text.replace(/[\s'’&.]+/g, "");
  if (!/^[a-z0-9]([a-z0-9-]{1,61}[a-z0-9])$/.test(label) || label.slice(2, 4) === "--") throw new OrderError("Use 3 to 63 letters, numbers or dashes, such as anjalisilks", "q");
  return { label, ending };
}

export interface DomainSearch { asked: string; exactTaken: boolean; offers: DomainOffer[] }

/** Names that are free now, with what they cost: what was asked for first, then the other endings, then similar names. */
export async function searchDomains(given: string): Promise<DomainSearch> {
  if (!domainSalesReady()) throw new OrderError("Buying a domain here is not open yet");
  const sales = await getDomainSales();
  if (!sales.endings.length) throw new OrderError("Buying a domain here is not open yet");
  const { label, ending = sales.endings[0]! } = readSearch(given.slice(0, 300), sales.endings);
  const endings = [ending, ...sales.endings.filter((e) => e !== ending)];
  try {
    const found = await ask<Found[]>("/api/domains/v1/availability", "POST", { domain: label, tlds: endings, with_alternatives: false });
    const free = new Set(found.filter(freeToBuy).map((f) => f.domain!.toLowerCase()));
    const names = endings.map((e) => `${label}.${e}`).filter((name) => free.has(name));
    const asked = `${label}.${ending}`;
    const exactTaken = !free.has(asked);
    if (exactTaken) {
      // Only an extra: without it the other endings are still shown.
      const similar = await ask<Found[]>("/api/domains/v1/availability", "POST", { domain: label, tlds: [ending], with_alternatives: true }).catch(() => []);
      for (const f of similar) if (f.is_alternative && freeToBuy(f) && !names.includes(f.domain!.toLowerCase())) names.push(f.domain!.toLowerCase());
    }
    const offers = (await Promise.all(names.slice(0, 8).map((name) => offerFor(name, sales)))).filter((o) => !!o);
    return { asked, exactTaken, offers };
  } catch (error) {
    throw sellerWords(error);
  }
}

/** One name, asked again right before it is paid for. */
export async function getDomainOffer(hostname: string): Promise<DomainOffer> {
  if (!domainSalesReady()) throw new OrderError("Buying a domain here is not open yet");
  const sales = await getDomainSales();
  const { label, ending } = readSearch(hostname.slice(0, 300), sales.endings);
  if (!ending) throw new OrderError("Choose a name from the list");
  try {
    const name = `${label}.${ending}`;
    const [found, offer] = await Promise.all([ask<Found[]>("/api/domains/v1/availability", "POST", { domain: label, tlds: [ending], with_alternatives: false }), offerFor(name, sales)]);
    if (!offer || !found.some((f) => f.domain?.toLowerCase() === name && freeToBuy(f))) throw new OrderError(`${name} is no longer free. Choose another name.`);
    return offer;
  } catch (error) {
    throw sellerWords(error);
  }
}

// ---------- the seller's order ----------

const ownerSchema = addressSchema.extend({ email: z.string().trim().toLowerCase().max(254).pipe(z.email("Enter the owner's email address")) });
export type DomainOwner = z.infer<typeof ownerSchema>;

function keysOrThrow(): RazorpayKeys {
  const keys = platformKeys();
  if (!keys) throw new OrderError("Paying online is not open yet. Please contact FashionOS.");
  return keys;
}

async function createOrder(storeId: string, offer: { hostname: string; amountPaise: number; costPaise: number; renewPaise: number }, renewal: boolean, owner: object) {
  const made = await askRazorpay<{ id: string }>(keysOrThrow(), "/orders", { amount: offer.amountPaise, currency: "INR", receipt: storeId, notes: { domain: offer.hostname, for: renewal ? "renewal" : "new" } })
    .catch((error) => {
      if (!(error instanceof RazorpayError)) throw error;
      console.error("Could not start a domain payment:", error.message);
      throw new OrderError("Online payment is not working right now. Try again in a few minutes.");
    });
  const { id } = await getDb().domainOrder.create({ data: { storeId, ...offer, renewal, owner, providerOrderId: made.id } });
  return id;
}

/** Starts a new name for a shop. Nothing is bought until it is paid. Returns the order to pay. */
export async function orderDomain(userId: string, storeSlug: string, hostname: string, input: Record<string, unknown>): Promise<string> {
  const store = await shopForDomain(userId, storeSlug);
  const parsed = ownerSchema.safeParse(input);
  if (!parsed.success) throw new OrderError(parsed.error.issues[0]!.message, String(parsed.error.issues[0]!.path[0]));
  if (input.agree !== "on") throw new OrderError("Tick the box to go on", "agree");
  const db = getDb();
  if (await db.domain.findFirst({ where: { storeId: store.id } })) throw new OrderError("Remove the domain you have first");
  const offer = await getDomainOffer(hostname);
  if (Number(input.amount) !== offer.firstPaise) throw new OrderError(`The price has changed to ${formatPaise(offer.firstPaise)}. Reload the page to see it.`);
  const running = await db.domainOrder.findFirst({ where: { renewal: false, status: "PAID", OR: [{ storeId: store.id }, { hostname: offer.hostname }] } });
  if (running) throw new OrderError(running.storeId === store.id ? `We are already buying ${running.hostname} for you` : `${offer.hostname} is no longer free. Choose another name.`);
  return createOrder(store.id, { hostname: offer.hostname, amountPaise: offer.firstPaise, costPaise: offer.costPaise, renewPaise: offer.renewPaise }, false, parsed.data);
}

/** What another year costs, once it can be paid for. */
export async function getRenewal(storeId: string, now = Date.now()): Promise<{ hostname: string; expiresAt: Date; amountPaise: number; costPaise: number } | null> {
  const row = await getDb().domain.findFirst({ where: { storeId, expiresAt: { lt: new Date(now + RENEW_DAYS * DAY) } } });
  if (!row?.expiresAt || !domainSalesReady()) return null;
  // Another year is sold also when the ending is no longer on sale for new names.
  const [price, { feePaise }] = await Promise.all([listPrice(splitName(row.hostname).ending).catch((error) => {
    if (!(error instanceof HostingerError)) throw error;
    console.error("Could not read a renewal price:", error.message);
    return null;
  }), getDomainSales()]);
  return price && { hostname: row.hostname, expiresAt: row.expiresAt, amountPaise: sellAt(price.renew, feePaise), costPaise: withTax(price.renew) };
}

export async function renewDomain(userId: string, storeSlug: string): Promise<string> {
  const store = await shopForDomain(userId, storeSlug);
  const due = await getRenewal(store.id);
  if (!due) throw new OrderError("This domain cannot be renewed yet");
  const last = await getDb().domainOrder.findFirst({ where: { storeId: store.id, hostname: due.hostname }, orderBy: { createdAt: "desc" } });
  if (last?.renewal && last.status === "PAID") throw new OrderError("You have paid for the next year already. We are renewing it.");
  return createOrder(store.id, { hostname: due.hostname, amountPaise: due.amountPaise, costPaise: due.costPaise, renewPaise: due.amountPaise }, true, (last?.owner as object | undefined) ?? {});
}

/** What the payment window needs. */
export async function getDomainPayment(storeId: string, orderId: unknown) {
  const order = isId(orderId) ? await getDb().domainOrder.findFirst({ where: { id: orderId, storeId, status: "CREATED", createdAt: { gt: new Date(Date.now() - DAY) } } }) : null;
  if (!order) throw new OrderError("This payment is no longer open. Start again from Web address.");
  return { keyId: keysOrThrow().keyId, providerOrderId: order.providerOrderId, amountPaise: order.amountPaise, hostname: order.hostname, renewal: order.renewal };
}

/** Asks Razorpay about unfinished domain payments. Safe to repeat. Returns how many turned out paid. */
export async function settleDomainOrders(storeId?: string): Promise<number> {
  const keys = platformKeys();
  if (!keys) return 0;
  const db = getDb();
  const open = await db.domainOrder.findMany({
    where: { storeId, status: "CREATED", createdAt: { gt: new Date(Date.now() - OPEN_DAYS * DAY) } }, include: { store: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: storeId ? 5 : 200,
  });
  let settled = 0;
  for (const row of open) {
    try {
      const { paid } = await findPaid(keys, row.providerOrderId, row.amountPaise);
      if (!paid) continue;
      const { count } = await db.domainOrder.updateMany({ where: { id: row.id, status: "CREATED" }, data: { status: "PAID", providerPaymentId: paid.id, paidAt: new Date() } });
      if (!count) continue;
      settled++;
      const { supportEmail } = await getPlatformSettings();
      if (supportEmail) {
        await sendEmail({
          to: supportEmail, subject: `${row.renewal ? "Renew" : "Buy"} ${row.hostname}`, lines: [`${row.store.name} has paid ${formatPaise(row.amountPaise)}.`],
          button: { label: "Open the order", url: `${process.env.ADMIN_URL ?? "http://localhost:3002"}/domains?show=orders` }, key: `domain-${row.id}`,
        });
      }
    } catch (error) {
      if (!(error instanceof RazorpayError)) throw error;
      console.error(`Could not check domain payment ${row.id}:`, error.message);
    }
  }
  return settled;
}

/** The newest order that was paid, whatever became of it. */
export const lastDomainOrder = (storeId: string) => getDb().domainOrder.findFirst({ where: { storeId, status: { not: "CREATED" } }, orderBy: { paidAt: "desc" } });
export const hasOpenDomainPayment = async (storeId: string) =>
  !!(await getDb().domainOrder.findFirst({ where: { storeId, status: "CREATED", createdAt: { gt: new Date(Date.now() - OPEN_DAYS * DAY) } }, select: { id: true } }));

// ---------- for FashionOS staff ----------

/** What staff still have to do something about. */
export const openDomainOrders = { status: { in: ["PAID", "FAILED"] as ("PAID" | "FAILED")[] } };
export const countDomainOrders = () => getDb().domainOrder.count({ where: openDomainOrders });

async function staffOrder(actorId: string, orderId: string): Promise<DomainOrder> {
  const db = getDb();
  await requireStaff(db, actorId);
  const order = isId(orderId) ? await db.domainOrder.findUnique({ where: { id: orderId } }) : null;
  if (!order) throw new PlatformError("Reload the page and try again");
  return order;
}

/** Until when Hostinger has a name for us, or null when it is not in our account or not ready. */
async function ownedUntil(hostname: string): Promise<Date | null> {
  const all = await ask<{ domain: string | null; status: string; expires_at: string | null }[]>("/api/domains/v1/portfolio");
  const mine = all.find((d) => d.domain?.toLowerCase() === hostname && d.status === "active");
  const until = mine?.expires_at ? new Date(mine.expires_at) : null;
  return until && !Number.isNaN(until.getTime()) ? until : null;
}

const staffWords = (error: unknown) => {
  if (error instanceof HostingerError) return new PlatformError(`Hostinger: ${error.message}`);
  return error instanceof OrderError ? new PlatformError(error.message) : error;
};

/** After buying or renewing at Hostinger. We look there ourselves, so a slip of the finger does not count. */
export async function markDomainBought(actorId: string, orderId: string) {
  const order = await staffOrder(actorId, orderId);
  if (order.status !== "PAID") throw new PlatformError("This order is not waiting to be bought");
  const db = getDb();
  let until: Date | null;
  try {
    until = await ownedUntil(order.hostname);
  } catch (error) {
    throw staffWords(error);
  }
  if (!until) throw new PlatformError(`Hostinger does not show ${order.hostname} as active in our account yet. Buy it first, or wait a few minutes.`);
  const domain = order.renewal ? await db.domain.findFirst({ where: { storeId: order.storeId, hostname: order.hostname } }) : null;
  if (domain?.expiresAt && until.getTime() - domain.expiresAt.getTime() < 300 * DAY) throw new PlatformError("Hostinger does not show another year for it yet. Renew it first, or wait a few minutes.");
  await db.$transaction(async (tx) => {
    const { count } = await tx.domainOrder.updateMany({ where: { id: order.id, status: "PAID" }, data: { status: "BOUGHT", doneAt: new Date() } });
    if (!count) throw new PlatformError("Somebody else has changed this order. Reload the page.");
    if (domain) await tx.domain.update({ where: { id: domain.id }, data: { expiresAt: until } });
    await tx.auditLog.create({ data: { actorId, storeId: order.storeId, action: order.renewal ? "domain.renewed" : "domain.bought", data: { domain: order.hostname, paid: formatPaise(order.amountPaise), until: until.toISOString() } } });
  });
  if (!order.renewal) await setUp(order);
}

/** Connects a bought name to its shop and sets its records at Hostinger. Safe to repeat. */
export async function setUpDomain(actorId: string, orderId: string) {
  const order = await staffOrder(actorId, orderId);
  if (order.status !== "BOUGHT" || order.renewal) throw new PlatformError("This domain is not bought yet");
  await setUp(order);
}

async function setUp({ storeId, hostname }: DomainOrder) {
  const db = getDb();
  try {
    const here = await db.domain.findFirst({ where: { storeId } });
    if (here && here.hostname !== hostname) throw new PlatformError(`The shop uses ${here.hostname}. Remove that first.`);
    if (!here) await attachDomain(storeId, hostname);
    const expiresAt = await ownedUntil(hostname);
    if (expiresAt) await db.domain.updateMany({ where: { storeId, hostname }, data: { expiresAt } });
    const { records } = await look(hostname);
    if (!records.length) throw new PlatformError("Vercel did not say which records to set. Press Connect again in a minute.");
    await setRecords(hostname, records);
  } catch (error) {
    throw staffWords(error);
  }
}

const LEADS = ["A", "AAAA", "CNAME", "ALIAS"];
const bare = (text: string) => text.replace(/^"|"$|\.$/g, "").toLowerCase();

/** Hostinger points a new name at its own waiting page; only those records make room for ours. */
async function setRecords(hostname: string, wanted: { type: string; name: string; value: string }[]) {
  const path = `/api/dns/v1/zones/${hostname}`;
  const zone = await ask<{ name: string; type: string; records: { content: string }[] }[]>(path);
  const there = (w: (typeof wanted)[number]) => zone.some((z) => z.name === w.name && z.type === w.type && z.records.some((r) => bare(r.content) === bare(w.value)));
  const missing = wanted.filter((w) => !there(w));
  const old = zone.filter((z) => LEADS.includes(z.type) && missing.some((w) => w.name === z.name && LEADS.includes(w.type)));
  if (old.length) await ask(path, "DELETE", { filters: old.map(({ name, type }) => ({ name, type })) });
  for (const { name, type, value } of missing) await ask(`${path}/records`, "POST", { name, type, content: value });
}

/** When a name cannot be bought: the seller gets everything back. Pressing it again finishes a refund that did not go through. */
export async function refundDomain(actorId: string, orderId: string, given: unknown) {
  const order = await staffOrder(actorId, orderId);
  const reason = order.status === "FAILED" ? order.reason : String(given ?? "").trim().slice(0, 200);
  if (!reason) throw new PlatformError("Write why, so the seller knows");
  if (order.status !== "PAID" && order.status !== "FAILED") throw new PlatformError("There is nothing to send back for this order");
  const db = getDb();
  if (order.status === "PAID") {
    // First, so nobody buys it while the money is on its way back.
    await db.$transaction(async (tx) => {
      const { count } = await tx.domainOrder.updateMany({ where: { id: order.id, status: "PAID" }, data: { status: "FAILED", reason } });
      if (!count) throw new PlatformError("Somebody else has changed this order. Reload the page.");
      await tx.auditLog.create({ data: { actorId, storeId: order.storeId, action: "domain.refused", data: { domain: order.hostname, amount: formatPaise(order.amountPaise), reason } } });
    });
  }
  try {
    const keys = platformKeys();
    if (!keys) throw new RazorpayError("no keys");
    const payment = `/payments/${encodeURIComponent(order.providerPaymentId!)}`;
    const { amount_refunded: back = 0 } = await askRazorpay<{ amount_refunded?: number }>(keys, payment);
    if (back < order.amountPaise) await askRazorpay(keys, `${payment}/refund`, { amount: order.amountPaise - back });
  } catch (error) {
    if (!(error instanceof RazorpayError)) throw error;
    console.error(`Could not send back domain payment ${order.id}:`, error.message);
    throw new PlatformError("The money could not be sent back just now. Press Send money back again in a few minutes.");
  }
  const { count } = await db.domainOrder.updateMany({ where: { id: order.id, status: "FAILED" }, data: { status: "REFUNDED", doneAt: new Date() } });
  if (!count) return;
  const shop = await ownerOf(order.storeId);
  if (shop?.to) {
    await sendEmail({
      to: shop.to, subject: `We could not get ${order.hostname}`, lines: [reason, `Your ${formatPaise(order.amountPaise)} is on its way back. Banks take up to a week.`],
      button: { label: "Choose another name", url: `${process.env.DASHBOARD_URL ?? "http://localhost:3001"}/${shop.slug}/domain` }, key: `domain-back-${order.id}`,
    });
  }
}

async function ownerOf(storeId: string) {
  const shop = await getDb().store.findUnique({ where: { id: storeId }, select: { slug: true, name: true, memberships: { where: { role: "OWNER" }, select: { user: { select: { email: true } } }, take: 1 } } });
  return shop && { slug: shop.slug, name: shop.name, to: shop.memberships[0]?.user.email };
}

// ---------- once a day ----------

/** Emails 30, 15 and 7 days before a name runs out. */
export async function remindAboutDomains(now = Date.now()): Promise<number> {
  if (!emailReady() || !domainSalesReady()) return 0;
  const rows = await getDb().domain.findMany({ where: { OR: [30, 15, 7].map((d) => ({ expiresAt: { gte: new Date(now + (d - 1) * DAY), lt: new Date(now + d * DAY) } })) } });
  let sent = 0;
  for (const row of rows) {
    const [shop, due, paid] = await Promise.all([ownerOf(row.storeId), getRenewal(row.storeId, now), paidRenewal(row.storeId, row.hostname)]);
    if (!shop?.to || !due || paid) continue;
    const day = row.expiresAt!.toLocaleDateString("en-IN", { dateStyle: "long", timeZone: "Asia/Kolkata" });
    const done = await sendEmail({
      to: shop.to, subject: `${row.hostname} runs out on ${day}`,
      lines: [`Another year costs ${formatPaise(due.amountPaise)}. If you do not pay, the name stops working and ${shop.name} goes back to its free address.`],
      button: { label: "Renew my domain", url: `${process.env.DASHBOARD_URL ?? "http://localhost:3001"}/${shop.slug}/domain` }, key: `domain-${row.id}-${row.expiresAt!.getTime()}-${Math.ceil((row.expiresAt!.getTime() - now) / DAY)}`,
    });
    if (done) sent++;
  }
  return sent;
}

const paidRenewal = (storeId: string, hostname: string) => getDb().domainOrder.findFirst({ where: { storeId, hostname, renewal: true, status: "PAID" }, select: { id: true } });

/** A name that ran out leaves its shop, so shoppers find it at the free address again. */
export async function dropExpiredDomains(now = Date.now()): Promise<number> {
  if (!domainSalesReady()) return 0;
  const db = getDb();
  const rows = await db.domain.findMany({ where: { expiresAt: { lt: new Date(now) } }, take: 50 });
  let dropped = 0;
  for (const row of rows) {
    try {
      // Renewed at Hostinger without anybody saying so here.
      const until = await ownedUntil(row.hostname);
      if (until && until.getTime() > now) await db.domain.update({ where: { id: row.id }, data: { expiresAt: until } });
      else if (!(await paidRenewal(row.storeId, row.hostname))) {
        await takeOff(row.storeId);
        dropped++;
      }
    } catch (error) {
      if (!(error instanceof HostingerError || error instanceof OrderError)) throw error;
      console.error(`Could not look after ${row.hostname}:`, error.message);
    }
  }
  return dropped;
}
