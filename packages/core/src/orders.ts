import { getDb, withStore, type Order, type OrderStatus, type Prisma, type Tx } from "@fashionos/db";
import { CatalogueError, rupeesToPaise } from "./catalogue";
import { applyCoupon } from "./coupons";
import { MAX_AREAS, MAX_LINES, MAX_PLACES, MAX_QUANTITY, parsePayment, parseShipping, paymentChoices, quoteDelivery, upiPattern, rateFor, setCartLine, photoShows, shippingFor, variantLabel, type CartLine } from "./checkout-rules";
import { MIN_ONLINE_PAISE, RazorpayError, settleOnlineOrder } from "./online-payment";
import { findMembership } from "./stores";
import { isId } from "./ids";
import { addressSchema, fieldErrors } from "./validation";

/** An error whose message is safe to show a shopper or owner. */
export class OrderError extends Error {
  constructor(message: string, readonly field?: string, readonly fields?: Record<string, string>) {
    super(message);
  }
}

const ORDERS_PER_PHONE_PER_HOUR = 5;
const MAX_ORDER_PAISE = 2_000_000_000; // stays inside a 32-bit column
/** The largest amount a money column can hold. */
const MAX_STORED_PAISE = 2_147_483_647;

// ---------- cart ----------

const sellable = { include: { product: true } } as const;
const pictured = {
  product: { include: { images: { orderBy: [{ position: "asc" }, { id: "asc" }] } } },
} satisfies Prisma.VariantInclude;

/** Current names, prices and stock for a cart. Items no longer on sale are dropped. Delivery is null until a pincode decides it. */
export async function priceCart(storeId: string, shipping: unknown, lines: CartLine[], couponCode = "", pincode = "") {
  const [variants, offer] = await withStore(storeId, async (tx) => {
    const found = await tx.variant.findMany({
      where: { id: { in: lines.map((l) => l.variantId) }, isActive: true, product: { status: "ACTIVE" } },
      include: pictured,
    });
    const subtotal = lines.reduce((sum, l) => sum + (found.find((v) => v.id === l.variantId)?.pricePaise ?? 0) * l.quantity, 0);
    return [found, couponCode && subtotal ? await applyCoupon(tx, couponCode, subtotal) : null] as const;
  });
  const byId = new Map(variants.map((v) => [v.id, v]));
  const items = lines.flatMap((line) => {
    const variant = byId.get(line.variantId);
    if (!variant) return [];
    // The photo of the chosen colour, if there is one.
    const { images } = variant.product;
    const photo = images.find((i) => i.variants.length && photoShows(i.variants, variant)) ?? images[0];
    return [{ ...line, variant, photoKey: photo?.key, totalPaise: variant.pricePaise * line.quantity, available: variant.stock >= line.quantity }];
  });
  const subtotalPaise = items.reduce((sum, i) => sum + i.totalPaise, 0);
  const delivery = quoteDelivery(parseShipping(shipping), pincode, subtotalPaise);
  const shippingPaise = items.length ? delivery.paise : 0;
  const freeFrom = delivery.rate?.freeAbovePaise ?? null;
  const discountPaise = offer?.discountPaise ?? 0;
  return {
    items,
    subtotalPaise,
    shippingPaise,
    /** The shop does not deliver to the pincode given. */
    refused: delivery.refused,
    /** How much more would make the delivery free. */
    shortPaise: shippingPaise && freeFrom !== null ? Math.max(0, freeFrom - subtotalPaise) : 0,
    discountPaise,
    coupon: offer?.coupon?.code ?? "",
    couponError: offer?.error ?? "",
    totalPaise: subtotalPaise - discountPaise + (shippingPaise ?? 0),
    canCheckout: items.length > 0 && items.every((i) => i.available),
  };
}

export type CartNotice = "quantity" | "unavailable" | "stock" | "full";

/** Adds to a cart only what is really on sale in this shop, up to the stock and the limits. */
export async function addToCart(storeId: string, lines: CartLine[], variantId: string, quantity: number):
  Promise<{ lines: CartLine[]; notice?: CartNotice }> {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) return { lines, notice: "quantity" };
  const variant = await withStore(storeId, (tx) =>
    tx.variant.findFirst({ where: { id: variantId, isActive: true, product: { status: "ACTIVE" } }, select: { stock: true } }),
  );
  if (!variant?.stock) return { lines, notice: "unavailable" };
  const already = lines.find((l) => l.variantId === variantId)?.quantity ?? 0;
  if (!already && lines.length >= MAX_LINES) return { lines, notice: "full" };
  const allowed = Math.min(already + quantity, variant.stock, MAX_QUANTITY);
  return { lines: setCartLine(lines, variantId, allowed), notice: allowed < already + quantity ? "stock" : undefined };
}

// ---------- placing an order ----------

interface PlaceOrder {
  storeId: string;
  lines: CartLine[];
  address: unknown;
  /** Same key, same order: protects against double taps and resubmits. */
  checkoutKey: string;
  /** What the shopper was shown. The server's own total is what is charged. */
  expectedTotalPaise: number;
  couponCode?: string;
  /** The signed-in shopper, if any. */
  accountId?: string;
  /** COD, RAZORPAY or UPI, out of what the shop offers. */
  payment?: string;
}

export async function lockOrders(tx: Tx, storeId: string) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${"orders:" + storeId}))::text`;
}

/** Stock is taken and the order recorded in one transaction. Any other than cash then waits until it is paid. */
export async function placeOrder({ storeId, lines, address, checkoutKey, expectedTotalPaise, couponCode, accountId, payment = "COD" }: PlaceOrder) {
  const parsed = addressSchema.safeParse(address);
  if (!parsed.success) throw new OrderError(parsed.error.issues[0]?.message ?? "Check your details", undefined, fieldErrors(parsed.error));
  const { name, phone } = parsed.data;
  if (!/^[\w-]{10,64}$/.test(checkoutKey)) throw new OrderError("Reload the page and try again");

  const wanted = new Map<string, number>();
  for (const { variantId, quantity } of lines) wanted.set(variantId, (wanted.get(variantId) ?? 0) + quantity);
  if (!wanted.size || wanted.size > MAX_LINES) throw new OrderError("Your cart is empty");
  if ([...wanted.values()].some((q) => !Number.isInteger(q) || q < 1 || q > MAX_QUANTITY)) {
    throw new OrderError(`You can buy up to ${MAX_QUANTITY} of one item`);
  }

  const store = await getDb().store.findUnique({ where: { id: storeId } });
  if (!store || store.status === "PAUSED") throw new OrderError("This shop is not taking orders");

  return withStore(storeId, async (tx) => {
    await lockOrders(tx, storeId);
    const existing = await tx.order.findFirst({ where: { checkoutKey } });
    if (existing) return existing;
    // After the line above: an order already placed stands, even if the shop has since changed what it offers.
    const paymentMethod = paymentChoices(store.payment).find((choice) => choice === payment);
    if (!paymentMethod) throw new OrderError("This shop has changed how it takes payment. Choose again.");
    const rate = rateFor(parseShipping(store.shipping), parsed.data.pincode);
    if (!rate) {
      const message = "This shop does not deliver to that pincode";
      throw new OrderError(message, undefined, { pincode: message });
    }

    const hourAgo = new Date(Date.now() - 3_600_000);
    const known = await tx.customer.findUnique({ where: { storeId_phone: { storeId, phone } }, select: { id: true } });
    if (known && (await tx.order.count({ where: { customerId: known.id, createdAt: { gt: hourAgo } } })) >= ORDERS_PER_PHONE_PER_HOUR) {
      throw new OrderError("Too many orders from this number. Please call the shop.");
    }

    const variants = await tx.variant.findMany({
      where: { id: { in: [...wanted.keys()] }, isActive: true, product: { status: "ACTIVE" } },
      orderBy: { id: "asc" },
      ...sellable,
    });
    if (variants.length !== wanted.size) throw new OrderError("An item is no longer on sale. Check your cart.");

    for (const variant of variants) {
      const quantity = wanted.get(variant.id)!;
      // Conditional update: only succeeds while enough stock is left.
      const { count } = await tx.variant.updateMany({
        where: { id: variant.id, stock: { gte: quantity } },
        data: { stock: { decrement: quantity } },
      });
      if (!count) throw new OrderError(`${variant.product.title} has sold out or has too little stock`);
    }

    const subtotalPaise = variants.reduce((sum, v) => sum + v.pricePaise * wanted.get(v.id)!, 0);
    const shippingPaise = shippingFor(rate, subtotalPaise);
    // Checked and counted under the shop's order lock, so a limited code cannot be overspent.
    const offer = couponCode ? await applyCoupon(tx, couponCode, subtotalPaise) : null;
    if (offer && "error" in offer) throw new OrderError(offer.error!);
    const discountPaise = offer?.discountPaise ?? 0;
    const totalPaise = subtotalPaise - discountPaise + shippingPaise;
    // The subtotal is stored too, and a discount can leave it far above the total.
    if (totalPaise > MAX_ORDER_PAISE || subtotalPaise > MAX_STORED_PAISE) throw new OrderError("This order is too large. Please call the shop.");
    if (totalPaise !== expectedTotalPaise) throw new OrderError("Prices have changed. Check the new total and order again.");

    if (paymentMethod === "RAZORPAY" && totalPaise && totalPaise < MIN_ONLINE_PAISE) throw new OrderError("This total is too small to pay online. Choose another way to pay.");

    const customer = await tx.customer.upsert({
      where: { storeId_phone: { storeId, phone } },
      create: { storeId, name, phone },
      update: {},
    });
    const last = await tx.order.findFirst({ orderBy: { number: "desc" }, select: { number: true } });
    const order = await tx.order.create({
      data: {
        storeId,
        number: (last?.number ?? 1000) + 1,
        customerId: customer.id,
        accountId,
        checkoutKey,
        // A code can make an order free, and then there is nothing to wait for.
        status: paymentMethod === "COD" || !totalPaise ? "CONFIRMED" : "PENDING_PAYMENT",
        paymentMethod,
        subtotalPaise,
        shippingPaise,
        discountPaise,
        couponId: offer?.coupon?.id,
        totalPaise,
        shippingAddress: parsed.data,
      },
    });
    if (offer?.coupon) await tx.coupon.update({ where: { id: offer.coupon.id }, data: { usedCount: { increment: 1 } } });
    await tx.orderItem.createMany({
      data: variants.map((v) => ({
        storeId,
        orderId: order.id,
        variantId: v.id,
        productId: v.productId,
        title: v.product.title,
        variantLabel: variantLabel(v),
        unitPricePaise: v.pricePaise,
        quantity: wanted.get(v.id)!,
      })),
    });
    return order;
  });
}

// ---------- reading and fulfilling ----------

export const ORDER_PAGE_SIZE = 24;

export async function listOrders(storeId: string, cursor?: string, pageSize = ORDER_PAGE_SIZE,
  { status, search, returns }: { status?: string; search?: string; /** Only returns waiting for an answer or a parcel. */ returns?: boolean } = {}) {
  // "1001" is an order number; a longer run of digits is a phone number.
  const digits = search?.replace(/\D/g, "").slice(-10) ?? "";
  // Something typed with no number in it matches nothing, not everything.
  if (search?.trim() && !digits) return { orders: [], nextCursor: null };
  const rows = await withStore(storeId, (tx) =>
    tx.order.findMany({
      where: {
        ...(status && Object.hasOwn(NEXT_STATUSES, status) && { status: status as OrderStatus }),
        ...(returns && { returnStatus: { in: ["REQUESTED", "APPROVED"] } }),
        ...(digits && (digits.length < 7 ? { number: Number(digits) } : { customer: { phone: { contains: digits } } })),
      },
      orderBy: { number: "desc" },
      take: pageSize + 1,
      ...(isId(cursor) && { cursor: { id: cursor }, skip: 1 }),
    }),
  );
  const orders = rows.slice(0, pageSize);
  return { orders, nextCursor: rows.length > pageSize ? orders.at(-1)!.id : null };
}

/** How many orders are at each stage, for the tabs. */
export async function countOrders(storeId: string): Promise<Partial<Record<OrderStatus, number>>> {
  const rows = await withStore(storeId, (tx) => tx.order.groupBy({ by: ["status"], _count: true }));
  return Object.fromEntries(rows.map((r) => [r.status, r._count]));
}

/** Returns a seller still has to deal with. */
export function countOpenReturns(storeId: string) {
  return withStore(storeId, (tx) => tx.order.count({ where: { status: "DELIVERED", returnStatus: { in: ["REQUESTED", "APPROVED"] } } }));
}

/** A shopper's own order, found by the number and phone they ordered with. */
export async function findOrderForShopper(storeId: string, number: string, phone: string) {
  const orderNumber = Number(number.replace(/\D/g, ""));
  const mobile = addressSchema.shape.phone.safeParse(phone);
  if (!mobile.success || !Number.isInteger(orderNumber) || orderNumber < 1 || orderNumber > 2_000_000_000) return null;
  return withStore(storeId, (tx) =>
    tx.order.findFirst({ where: { number: orderNumber, customer: { phone: mobile.data } }, select: { id: true } }),
  );
}

export function getOrder(storeId: string, id: string) {
  return withStore(storeId, (tx) => tx.order.findFirst({ where: { id }, include: { items: true } }));
}

export const NEXT_STATUSES: Record<OrderStatus, OrderStatus[]> = {
  PENDING_PAYMENT: ["CONFIRMED", "CANCELLED"], // confirmed here means the seller has the money
  CONFIRMED: ["PACKED", "CANCELLED"],
  PACKED: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED", "CANCELLED"], // cancelled here means refused or returned
  DELIVERED: [],
  CANCELLED: [],
};

/** Cancelling puts the stock back, exactly once. Call inside the shop's order lock. */
export async function moveOrder(tx: Tx, orderId: string, status: OrderStatus, allowed: (from: OrderStatus, order: Order) => boolean, extra: Prisma.OrderUpdateManyMutationInput = {}) {
  const order = await tx.order.findFirst({ where: { id: orderId }, include: { items: { orderBy: { variantId: "asc" } } } });
  if (!order || !allowed(order.status, order)) throw new OrderError("That order has already changed. Reload the page.");
  const { count } = await tx.order.updateMany({ where: { id: orderId, status: order.status }, data: { ...extra, status } });
  if (!count) throw new OrderError("That order has already changed. Reload the page.");
  if (status !== "CANCELLED") return;
  if (order.couponId) await tx.coupon.updateMany({ where: { id: order.couponId, usedCount: { gt: 0 } }, data: { usedCount: { decrement: 1 } } });
  for (const item of order.items) {
    if (item.variantId) await tx.variant.updateMany({ where: { id: item.variantId }, data: { stock: { increment: item.quantity } } });
  }
}

/** Runs a seller's change to an order while no checkout can touch the same stock. */
async function changeOrder(userId: string, storeSlug: string, orderId: string, change: (tx: Tx) => Promise<void>) {
  if (!isId(orderId)) throw new OrderError("Reload the page and try again");
  const membership = await findMembership(userId, storeSlug);
  if (!membership || membership.store.status === "PAUSED") throw new OrderError("You cannot change this order");
  await withStore(membership.storeId, async (tx) => {
    await lockOrders(tx, membership.storeId);
    await change(tx);
  });
}

export async function updateOrderStatus(userId: string, storeSlug: string, orderId: string, status: OrderStatus) {
  const membership = status === "CANCELLED" && isId(orderId) ? await findMembership(userId, storeSlug) : null;
  // When Razorpay cannot be asked the seller may still cancel: a payment found later is shown as money to send back.
  if (membership && (await justPaid(membership.storeId, orderId).catch(() => false))) throw new OrderError("The customer has just paid for this order. Reload the page.");
  return changeOrder(userId, storeSlug, orderId, (tx) =>
    // Only Razorpay says that an order paid there is paid.
    moveOrder(tx, orderId, status, (from, order) => NEXT_STATUSES[from].includes(status) && !(status === "CONFIRMED" && order.paymentMethod === "RAZORPAY"), status === "CONFIRMED" ? { paidAt: new Date() } : {}));
}

/** Whether an order still shown as unpaid turns out to be paid. */
async function justPaid(storeId: string, orderId: string) {
  const waiting = await withStore(storeId, (tx) => tx.order.count({ where: { id: orderId, status: "PENDING_PAYMENT", paymentMethod: "RAZORPAY" } }));
  return waiting > 0 && (await settleOnlineOrder(storeId, orderId)) === "paid";
}

/** The courier and its number, shown to the shopper. Blank clears it. */
export function setTracking(userId: string, storeSlug: string, orderId: string, courier: string, code: string) {
  const [name, number] = [courier.trim(), code.trim()];
  if (name.length > 60) throw new OrderError("Use at most 60 characters", "courier");
  if (!/^[\w\-/ ]{0,60}$/.test(number)) throw new OrderError("Use only letters, numbers and dashes", "trackingCode");
  return changeOrder(userId, storeSlug, orderId, async (tx) => {
    const { count } = await tx.order.updateMany({ where: { id: orderId, status: { in: ["PACKED", "SHIPPED", "DELIVERED"] } }, data: { courier: name, trackingCode: number } });
    if (!count) throw new OrderError("Mark the order packed first");
  });
}

// ---------- what a shopper can do to their own order ----------

/** Only before it is packed, and only while no money has been sent: after that the shop has to return it. */
export const canCancelOwn = (order: { status: string; paymentMethod: string; paymentRef: string; totalPaise: number }) =>
  (order.status === "CONFIRMED" && (order.paymentMethod === "COD" || !order.totalPaise)) || (order.status === "PENDING_PAYMENT" && !order.paymentRef);

/** The caller has checked that the order is theirs. */
export async function cancelOwnOrder(storeId: string, orderId: string) {
  const paid = await justPaid(storeId, orderId).catch((error) => {
    if (error instanceof RazorpayError) throw new OrderError("We could not check your payment just now. Try again in a minute.");
    throw error;
  });
  if (paid) throw new OrderError("This order is paid now. Contact the shop to cancel it.");
  await withStore(storeId, async (tx) => {
    await lockOrders(tx, storeId);
    await moveOrder(tx, orderId, "CANCELLED", (_, order) => canCancelOwn(order));
  });
}

/** The shopper says they have paid. The seller still checks their own account before packing. */
export async function givePaymentRef(storeId: string, orderId: string, given: string) {
  const paymentRef = given.replace(/\s/g, "").toUpperCase();
  if (!/^[A-Z0-9]{8,35}$/.test(paymentRef)) throw new OrderError("Enter the UPI reference number from your payment app, usually 12 digits", "paymentRef");
  await withStore(storeId, async (tx) => {
    await lockOrders(tx, storeId);
    const used = await tx.order.findFirst({ where: { paymentRef, id: { not: orderId } }, select: { id: true } });
    if (used) throw new OrderError("That number was given for another order. Check it and try again.", "paymentRef");
    const { count } = await tx.order.updateMany({ where: { id: orderId, status: "PENDING_PAYMENT", paymentMethod: "UPI" }, data: { paymentRef } });
    if (!count) throw new OrderError("This order is not waiting for payment. Reload the page.");
  });
}

export async function requestReturn(storeId: string, orderId: string, reason: string) {
  const text = reason.trim();
  if (text.length < 5 || text.length > 500) throw new OrderError("Tell the shop what is wrong, in 5 to 500 characters", "reason");
  const { count } = await withStore(storeId, (tx) =>
    tx.order.updateMany({ where: { id: orderId, status: "DELIVERED", returnStatus: "" }, data: { returnStatus: "REQUESTED", returnReason: text } }));
  if (!count) throw new OrderError("This order cannot be returned here. Please contact the shop.");
}

export type ReturnAnswer = "APPROVED" | "DECLINED" | "RETURNED";

/** RETURNED means the parcel is back: the order is closed and the stock goes back on sale. */
export function answerReturn(userId: string, storeSlug: string, orderId: string, answer: ReturnAnswer) {
  return changeOrder(userId, storeSlug, orderId, async (tx) => {
    const from = answer === "RETURNED" ? "APPROVED" : "REQUESTED";
    const { count } = await tx.order.updateMany({ where: { id: orderId, status: "DELIVERED", returnStatus: from }, data: { returnStatus: answer } });
    if (!count) throw new OrderError("That return has already changed. Reload the page.");
    if (answer === "RETURNED") await moveOrder(tx, orderId, "CANCELLED", (status) => status === "DELIVERED");
  });
}

/** Ids of what sold most in the last 90 days and can be bought now, most first. Cancelled and unpaid orders do not count. */
export async function bestsellerIds(storeId: string, take = 12): Promise<string[]> {
  const since = new Date(Date.now() - 90 * 86_400_000);
  const rows = await withStore(storeId, (tx) => tx.$queryRaw<{ id: string }[]>`
    SELECT i."productId" AS id FROM "Order" o
      JOIN "OrderItem" i ON i."storeId" = o."storeId" AND i."orderId" = o.id
      JOIN "Product" p ON p."storeId" = i."storeId" AND p.id = i."productId"
    WHERE o."storeId" = ${storeId} AND o.status NOT IN ('CANCELLED', 'PENDING_PAYMENT') AND o."createdAt" >= ${since} AND p.status = 'ACTIVE'
      AND EXISTS (SELECT 1 FROM "Variant" v WHERE v."storeId" = p."storeId" AND v."productId" = p.id AND v."isActive" AND v.stock > 0)
    GROUP BY i."productId" ORDER BY SUM(i.quantity) DESC, i."productId" LIMIT ${take}`);
  return rows.map((r) => r.id);
}

// ---------- delivery charges ----------

/** What the dashboard sends: rupees and days as typed. */
export interface DeliveryInput {
  /** The charge outside the places. */
  flat?: string; elsewhere?: boolean; places?: { name?: string; areas?: string; flat?: string }[];
  freeAbove?: string; minDays?: string; maxDays?: string;
}

/** `where` starts the message, so the seller knows which place is meant. */
function readAmount(typed: unknown, field: string, where = ""): number {
  try {
    return rupeesToPaise(String(typed ?? "").trim() || "0");
  } catch (error) {
    throw error instanceof CatalogueError ? new OrderError(where + error.message, field) : error;
  }
}

function readDays(typed: unknown, field: string): number | null {
  const text = String(typed ?? "").trim();
  if (!text) return null;
  const number = Number(text);
  if (!Number.isInteger(number) || number < 1 || number > 60) throw new OrderError("Enter a number of days from 1 to 60", field);
  return number;
}

/** Blank "free above" means never free. Places come first; the rest is what applies everywhere else. */
export async function setShipping(userId: string, storeSlug: string, input: DeliveryInput) {
  const membership = await findMembership(userId, storeSlug);
  if (!membership || membership.role === "STAFF" || membership.store.status !== "ACTIVE") {
    throw new OrderError("You cannot change this shop");
  }
  const given = Array.isArray(input.places) ? input.places : [];
  if (given.length > MAX_PLACES) throw new OrderError(`Use at most ${MAX_PLACES} places`);
  const owners = new Map<string, string>();
  const places = given.map((place) => {
    const name = String(place?.name ?? "").trim();
    if (!name || name.length > 40) throw new OrderError("Give every place a name of up to 40 characters", "name");
    const areas = [...new Set(String(place.areas ?? "").split(/[\s,]+/).filter(Boolean))];
    if (!areas.length) throw new OrderError(`${name}: add its pincodes, or how they start`, "areas");
    if (areas.length > MAX_AREAS) throw new OrderError(`${name}: use at most ${MAX_AREAS} pincodes. The first digits are enough: 625 covers all of 625001 to 625999.`, "areas");
    for (const area of areas) {
      if (!/^[1-9]\d{0,5}$/.test(area)) throw new OrderError(`${name}: "${area.slice(0, 20)}" is not a pincode or the start of one`, "areas");
      if (owners.has(area)) throw new OrderError(`${area} is in both ${owners.get(area)} and ${name}. Keep it in one.`, "areas");
      owners.set(area, name);
    }
    return { name, areas, flatPaise: readAmount(place.flat, "flat", `${name}: `) };
  });
  const elsewhere = input.elsewhere !== false;
  if (!elsewhere && !places.length) throw new OrderError("Add a place you deliver to, or deliver everywhere");
  const [minDays, maxDays] = [readDays(input.minDays, "minDays"), readDays(input.maxDays, "maxDays")];
  if (minDays && maxDays && minDays > maxDays) throw new OrderError("The longest time is less than the shortest time", "maxDays");
  const shipping = {
    flatPaise: elsewhere ? readAmount(input.flat, "flat") : 0, elsewhere, places,
    freeAbovePaise: String(input.freeAbove ?? "").trim() ? readAmount(input.freeAbove, "freeAbove") : null, minDays, maxDays,
  };
  await getDb().store.update({ where: { id: membership.storeId }, data: { shipping } });
}

// ---------- payment ----------

export interface PaymentInput { cod?: boolean; upiId?: string; upiName?: string }

/** Only the owner: this decides where shoppers send their money. */
export async function setPayment(userId: string, storeSlug: string, input: PaymentInput) {
  const membership = await findMembership(userId, storeSlug);
  if (!membership || membership.role !== "OWNER" || membership.store.status !== "ACTIVE") throw new OrderError("Only the owner can change this");
  const [upiId, upiName] = [input.upiId, input.upiName].map((v) => String(v ?? "").trim()) as [string, string];
  if (upiId && !upiPattern.test(upiId)) throw new OrderError("That is not a UPI ID. It looks like name@bank.", "upiId");
  if (upiName.length > 60) throw new OrderError("Use at most 60 characters", "upiName");
  const cod = input.cod === true;
  const { razorpay } = parsePayment(membership.store.payment);
  if (!cod && !upiId && !razorpay) throw new OrderError("Turn on cash on delivery or add a UPI ID, so people can order", "upiId");
  await getDb().store.update({ where: { id: membership.storeId }, data: { payment: { cod, upiId, upiName, razorpay } } });
}
