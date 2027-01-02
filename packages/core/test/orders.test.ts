import { randomUUID } from "node:crypto";
import { createClient, disconnectDb } from "@fashionos/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addVariants, createProduct, deleteVariant, getProduct, requireShop, saveVariant, updateProduct, type Shop } from "../src/catalogue";
import { parseCart, serialiseCart, setCartLine, shippingFor } from "../src/checkout-rules";
import { addToCart, bestsellerIds, getOrder, placeCodOrder, priceCart, setShipping, updateOrderStatus } from "../src/orders";
import { createStore } from "../src/stores";

const admin = createClient(process.env.TEST_ADMIN_URL!);
const run = Date.now().toString(36);
const slug = `ord-${run}`;
const userId = slug;
let shop: Shop;
let other: Shop;
let phone = 9000000000;
let sku = 0;

const address = () => ({ name: "Asha", phone: String(phone++), address: "12 Main Road", city: "Coimbatore", state: "Tamil Nadu", pincode: "641001" });

async function makeItem(stock: number, price = "500", target = shop) {
  const product = await createProduct(target, { title: `Item ${++sku}`, status: "ACTIVE" },
    { sku: `S${sku}`, price, stock, size: "M", colour: "Red" });
  const full = (await getProduct(target.id, product.id))!;
  return { productId: product.id, variantId: full.variants[0]!.id };
}
const stockOf = async (productId: string) => (await getProduct(shop.id, productId))!.variants[0]?.stock;
const order = (lines: { variantId: string; quantity: number }[], total: number, key: string = randomUUID()) =>
  placeCodOrder({ storeId: shop.id, lines, address: address(), checkoutKey: key, expectedTotalPaise: total });

beforeAll(async () => {
  for (const id of [userId, `${userId}-b`]) {
    await admin.user.create({ data: { id, name: "o", email: `${id}@example.test` } });
    await createStore(id, { name: "Orders", slug: id });
  }
  shop = await requireShop(userId, slug);
  other = await requireShop(`${userId}-b`, `${slug}-b`);
});

afterAll(async () => {
  await admin.$disconnect();
  await disconnectDb();
});

describe("cart", () => {
  it("accepts only ids and sane quantities", () => {
    const cart = setCartLine(setCartLine([], "a", 2), "b", 99);
    expect(parseCart(serialiseCart(cart))).toEqual([{ variantId: "a", quantity: 2 }, { variantId: "b", quantity: 10 }]);
    expect(setCartLine(cart, "a", 0)).toHaveLength(1);
    for (const bad of [undefined, "nonsense", '[["a",-1]]', '[["a",1.5]]', '{"price":1}']) expect(parseCart(bad)).toEqual([]);
  });

  it("charges delivery unless the order is large enough", () => {
    const rule = { flatPaise: 8000, freeAbovePaise: 200000 };
    expect(shippingFor(rule, 199999)).toBe(8000);
    expect(shippingFor(rule, 200000)).toBe(0);
  });
});

describe("checkout with cash on delivery", () => {
  it("prices on the server, takes stock and records what was bought", async () => {
    await setShipping(userId, slug, { flat: "80", freeAbove: "2000" });
    const item = await makeItem(5);
    const priced = await priceCart(shop.id, { flatPaise: 8000, freeAbovePaise: 200000 }, [{ variantId: item.variantId, quantity: 2 }]);
    expect(priced.totalPaise).toBe(108000);
    const placed = await order([{ variantId: item.variantId, quantity: 2 }], 108000);
    expect(await stockOf(item.productId)).toBe(3);
    const saved = (await getOrder(shop.id, placed.id))!;
    expect(saved).toMatchObject({ status: "CONFIRMED", subtotalPaise: 100000, shippingPaise: 8000, totalPaise: 108000 });
    expect(saved.items[0]).toMatchObject({ unitPricePaise: 50000, quantity: 2, variantLabel: "Red, M" });
    expect(await getOrder(other.id, placed.id)).toBeNull();
  });

  it("sells the last item to only one of two people", async () => {
    const item = await makeItem(1);
    const lines = [{ variantId: item.variantId, quantity: 1 }];
    const results = await Promise.allSettled([order(lines, 58000), order(lines, 58000)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await stockOf(item.productId)).toBe(0);
  });

  it("changes nothing if any item fails", async () => {
    const good = await makeItem(5);
    const none = await makeItem(0);
    await expect(order([{ variantId: good.variantId, quantity: 1 }, { variantId: none.variantId, quantity: 1 }], 108000)).rejects.toThrow("sold out");
    expect(await stockOf(good.productId)).toBe(5);
  });

  it("makes one order from a repeated submit", async () => {
    const item = await makeItem(5);
    const lines = [{ variantId: item.variantId, quantity: 1 }];
    const key = randomUUID();
    const [a, b] = await Promise.all([order(lines, 58000, key), order(lines, 58000, key)]);
    expect(a.id).toBe(b.id);
    expect(await stockOf(item.productId)).toBe(4);
  });

  it("rejects a stale total, hidden products, other shops' items and bad details", async () => {
    const item = await makeItem(5);
    const lines = [{ variantId: item.variantId, quantity: 1 }];
    await expect(order(lines, 1)).rejects.toThrow("Prices have changed");
    const theirs = await makeItem(5, "1", other);
    await expect(order([{ variantId: theirs.variantId, quantity: 1 }], 8100)).rejects.toThrow("no longer on sale");
    await expect(placeCodOrder({ storeId: shop.id, lines, address: { ...address(), phone: "123" }, checkoutKey: randomUUID(), expectedTotalPaise: 58000 }))
      .rejects.toThrow("mobile");
    await updateProduct(shop, item.productId, { title: "Hidden", status: "DRAFT" });
    await expect(order(lines, 58000)).rejects.toThrow("no longer on sale");
    expect(await stockOf(item.productId)).toBe(5);
  });

  it("returns stock on cancel, once, and only for members", async () => {
    const item = await makeItem(2);
    const placed = await order([{ variantId: item.variantId, quantity: 2 }], 108000);
    await expect(updateOrderStatus(`${userId}-b`, slug, placed.id, "CANCELLED")).rejects.toThrow("cannot");
    await expect(updateOrderStatus(userId, slug, placed.id, "DELIVERED")).rejects.toThrow("already changed");
    const results = await Promise.allSettled([
      updateOrderStatus(userId, slug, placed.id, "CANCELLED"),
      updateOrderStatus(userId, slug, placed.id, "CANCELLED"),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await stockOf(item.productId)).toBe(2);
  });

  it("keeps order history when a sold size is removed, and refuses stale stock edits", async () => {
    const item = await makeItem(3);
    const placed = await order([{ variantId: item.variantId, quantity: 1 }], 58000);
    const edit = { sku: `E${sku}`, price: "500", size: "M", colour: "Red", stock: "3", previousStock: "3" };
    await expect(saveVariant(shop, item.productId, edit, item.variantId)).rejects.toThrow("changed");
    expect(await stockOf(item.productId)).toBe(2);

    await saveVariant(shop, item.productId, { ...edit, sku: `F${sku}`, size: "L" });
    await deleteVariant(shop, item.productId, item.variantId);
    expect((await getOrder(shop.id, placed.id))?.items[0]).toMatchObject({ variantId: null, unitPricePaise: 50000 });
  });
});

describe("adding to the cart", () => {
  it("takes only this shop's items on sale, up to the stock", async () => {
    const { variantId } = await makeItem(3);
    const elsewhere = await makeItem(3, "500", other);
    expect(await addToCart(shop.id, [], variantId, Number("abc"))).toEqual({ lines: [], notice: "quantity" });
    expect(await addToCart(shop.id, [], "nothing", 1)).toEqual({ lines: [], notice: "unavailable" });
    expect((await addToCart(shop.id, [], elsewhere.variantId, 1)).notice).toBe("unavailable");
    const first = await addToCart(shop.id, [], variantId, 2);
    expect(first).toEqual({ lines: [{ variantId, quantity: 2 }], notice: undefined });
    expect(await addToCart(shop.id, first.lines, variantId, 5)).toEqual({ lines: [{ variantId, quantity: 3 }], notice: "stock" });
  });
});

describe("bestsellers", () => {
  it("counts pieces sold, leaving out cancelled orders and other shops", async () => {
    const [most, some, none] = [await makeItem(50), await makeItem(50), await makeItem(50)];
    await order([{ variantId: some.variantId, quantity: 8 }], 400000);
    await order([{ variantId: most.variantId, quantity: 10 }], 500000);
    const dropped = await order([{ variantId: none.variantId, quantity: 10 }], 500000);
    await updateOrderStatus(userId, slug, dropped.id, "CANCELLED");
    const ids = await bestsellerIds(shop.id, 50);
    expect(ids.indexOf(most.productId)).toBeGreaterThanOrEqual(0);
    expect(ids.indexOf(most.productId)).toBeLessThan(ids.indexOf(some.productId));
    expect(ids).not.toContain(none.productId);
    expect(await bestsellerIds(other.id)).not.toContain(most.productId);
  });

  it("keeps sales of a deleted size, and leaves out what cannot be bought before counting", async () => {
    const [deleted, soldOut] = [await makeItem(50), await makeItem(10)];
    await order([{ variantId: deleted.variantId, quantity: 9 }], 450000);
    await order([{ variantId: soldOut.variantId, quantity: 10 }], 500000);
    await addVariants(shop, deleted.productId, [{ sku: `S${++sku}`, price: "500", stock: 5, size: "L", colour: "Red" }]);
    await deleteVariant(shop, deleted.productId, deleted.variantId);
    const ids = await bestsellerIds(shop.id, 50);
    expect(ids).toContain(deleted.productId);
    expect(ids).not.toContain(soldOut.productId);
  });
});
