import { getDb, withStore, type OrderStatus, type Prisma, type Tx } from "@fashionos/db";
import { CatalogueError, rupeesToPaise } from "./catalogue";
import { applyCoupon } from "./coupons";
import { MAX_LINES, MAX_QUANTITY, parseShipping, setCartLine, photoShows, shippingFor, variantLabel, type CartLine } from "./checkout-rules";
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

/** Current names, prices and stock for a cart. Items no longer on sale are dropped. */
export async function priceCart(storeId: string, shipping: unknown, lines: CartLine[], couponCode = "") {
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
  const shippingPaise = items.length ? shippingFor(parseShipping(shipping), subtotalPaise) : 0;
  const discountPaise = offer?.discountPaise ?? 0;
  return {
    items,
    subtotalPaise,
    shippingPaise,
    discountPaise,
    coupon: offer?.coupon?.code ?? "",
    couponError: offer?.error ?? "",
    totalPaise: subtotalPaise - discountPaise + shippingPaise,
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
}


async function lockOrders(tx: Tx, storeId: string) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${"orders:" + storeId}))::text`;
}

/** Cash on delivery: stock is taken and the order confirmed in one transaction. */
export async function placeCodOrder({ storeId, lines, address, checkoutKey, expectedTotalPaise, couponCode }: PlaceOrder) {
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
    const shippingPaise = shippingFor(parseShipping(store.shipping), subtotalPaise);
    // Checked and counted under the shop's order lock, so a limited code cannot be overspent.
    const offer = couponCode ? await applyCoupon(tx, couponCode, subtotalPaise) : null;
    if (offer && "error" in offer) throw new OrderError(offer.error!);
    const discountPaise = offer?.discountPaise ?? 0;
    const totalPaise = subtotalPaise - discountPaise + shippingPaise;
    // The subtotal is stored too, and a discount can leave it far above the total.
    if (totalPaise > MAX_ORDER_PAISE || subtotalPaise > MAX_STORED_PAISE) throw new OrderError("This order is too large. Please call the shop.");
    if (totalPaise !== expectedTotalPaise) throw new OrderError("Prices have changed. Check the new total and order again.");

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
        checkoutKey,
        status: "CONFIRMED",
        paymentMethod: "COD",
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
  { status, search }: { status?: string; search?: string } = {}) {
  // "1001" is an order number; a longer run of digits is a phone number.
  const digits = search?.replace(/\D/g, "").slice(-10) ?? "";
  // Something typed with no number in it matches nothing, not everything.
  if (search?.trim() && !digits) return { orders: [], nextCursor: null };
  const rows = await withStore(storeId, (tx) =>
    tx.order.findMany({
      where: {
        ...(status && Object.hasOwn(NEXT_STATUSES, status) && { status: status as OrderStatus }),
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
  PENDING_PAYMENT: ["CANCELLED"],
  CONFIRMED: ["PACKED", "CANCELLED"],
  PACKED: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED", "CANCELLED"], // cancelled here means refused or returned
  DELIVERED: [],
  CANCELLED: [],
};

/** Cancelling puts the stock back, exactly once. */
export async function updateOrderStatus(userId: string, storeSlug: string, orderId: string, status: OrderStatus) {
  if (!isId(orderId)) throw new OrderError("Reload the page and try again");
  const membership = await findMembership(userId, storeSlug);
  if (!membership || membership.store.status === "PAUSED") throw new OrderError("You cannot change this order");
  const storeId = membership.storeId;
  await withStore(storeId, async (tx) => {
    // Waits for any checkout, which holds the same coupon and stock rows.
    await lockOrders(tx, storeId);
    const order = await tx.order.findFirst({ where: { id: orderId }, include: { items: { orderBy: { variantId: "asc" } } } });
    if (!order || !NEXT_STATUSES[order.status].includes(status)) {
      throw new OrderError("That order has already changed. Reload the page.");
    }
    const { count } = await tx.order.updateMany({ where: { id: orderId, status: order.status }, data: { status } });
    if (!count) throw new OrderError("That order has already changed. Reload the page.");
    if (status === "CANCELLED") {
      if (order.couponId) await tx.coupon.updateMany({ where: { id: order.couponId, usedCount: { gt: 0 } }, data: { usedCount: { decrement: 1 } } });
      for (const item of order.items) {
        if (item.variantId) {
          await tx.variant.updateMany({ where: { id: item.variantId }, data: { stock: { increment: item.quantity } } });
        }
      }
    }
  });
}

// ---------- delivery charges ----------

/** Rupee strings from the dashboard. Blank "free above" means never free. */
export async function setShipping(userId: string, storeSlug: string, flat: string, freeAbove: string) {
  const membership = await findMembership(userId, storeSlug);
  if (!membership || membership.role === "STAFF" || membership.store.status !== "ACTIVE") {
    throw new OrderError("You cannot change this shop");
  }
  const amount = (value: string, field: string) => {
    try {
      return rupeesToPaise(value);
    } catch (error) {
      throw error instanceof CatalogueError ? new OrderError(error.message, field) : error;
    }
  };
  const shipping = {
    flatPaise: amount(flat.trim() || "0", "flat"),
    freeAbovePaise: freeAbove.trim() ? amount(freeAbove, "freeAbove") : null,
  };
  await getDb().store.update({ where: { id: membership.storeId }, data: { shipping } });
}
