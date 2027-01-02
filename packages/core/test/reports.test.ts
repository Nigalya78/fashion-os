import { randomUUID } from "node:crypto";
import { createClient, disconnectDb } from "@fashionos/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createProduct, getProduct, listProducts, requireShop, type Shop } from "../src/catalogue";
import { placeOrder, updateOrderStatus } from "../src/orders";
import { allowedRanges, csvCell, lowStock, ordersCsv, readRange, salesReport } from "../src/reports";
import { createStore } from "../src/stores";

const admin = createClient(process.env.TEST_ADMIN_URL!);
const slug = `rep-${Date.now().toString(36)}`;
let shop: Shop;
let variantId: string;
let phone = 9300000000;
// Half past midnight on 1 March in India, which is still 28 February in UTC.
const NOW = new Date("2026-02-28T19:00:00Z");

async function sell(when: string, quantity = 1, name = "Asha") {
  const order = await placeOrder({
    storeId: shop.id, lines: [{ variantId, quantity }], checkoutKey: randomUUID(), expectedTotalPaise: 50000 * quantity,
    address: { name, phone: String(phone++), address: "12 Main Road", city: "Madurai", state: "Tamil Nadu", pincode: "625001" },
  });
  await admin.order.update({ where: { id: order.id }, data: { createdAt: new Date(when) } });
  return order.id;
}

beforeAll(async () => {
  for (const id of [slug, `${slug}-b`]) await admin.user.create({ data: { id, name: "o", email: `${id}@example.test` } });
  await createStore(slug, { name: "Report", slug });
  await createStore(`${slug}-b`, { name: "Other", slug: `${slug}-b` });
  shop = await requireShop(slug, slug);
  const product = await createProduct(shop, { title: "Saree", status: "ACTIVE" }, [{ sku: "A", price: "500", stock: 13, colour: "Red" }, { sku: "B", price: "500", stock: 2, colour: "Blue" }]);
  await createProduct(shop, { title: "Draft", status: "DRAFT" }, { sku: "C", price: "500", stock: 0 });
  variantId = (await getProduct(shop.id, product.id))!.variants.find((v) => v.colour === "Red")!.id;
  await sell("2026-02-28T18:45:00Z", 2); // 1 March in India
  await sell("2026-02-28T18:15:00Z"); // 28 February
  await sell("2026-02-22T18:31:00Z", 1, "=HYPERLINK(1)"); // 23 February, the first of seven days
  await sell("2026-02-22T18:29:00Z", 3); // one minute earlier: the week before
  await updateOrderStatus(slug, slug, await sell("2026-02-25T06:00:00Z", 4), "CANCELLED");
});

afterAll(async () => {
  await admin.$disconnect();
  await disconnectDb();
});

describe("sales report", () => {
  it("counts days as they are in India, next to the days before", async () => {
    const r = await salesReport(shop.id, 7, NOW);
    expect(r.bars.map((b) => b.key)).toEqual(["2026-02-23", "2026-02-24", "2026-02-25", "2026-02-26", "2026-02-27", "2026-02-28", "2026-03-01"]);
    expect(r.bars.map((b) => b.paise)).toEqual([50000, 0, 0, 0, 0, 50000, 100000]);
    expect(r).toMatchObject({ orders: 3, paise: 200000, previous: { orders: 1, paise: 150000 }, cancelled: 1 });
    expect(r.products).toEqual([{ id: expect.any(String), title: "Saree", pieces: 4, paise: 200000 }]);
    expect(r.methods).toEqual([{ method: "COD", orders: 3, paise: 200000 }]);
  });

  it("shows a year by month, and nothing of another shop", async () => {
    const year = await salesReport(shop.id, 365, NOW);
    expect(year.bars.length).toBeGreaterThanOrEqual(12);
    expect(year.bars.at(-1)).toEqual({ key: "2026-03", orders: 1, paise: 100000 });
    expect(year.orders).toBe(4);
    const other = await requireShop(`${slug}-b`, `${slug}-b`);
    expect((await salesReport(other.id, 30, NOW)).orders).toBe(0);
  });

  it("keeps long periods for plans that have them", () => {
    const plan = (fullReports: boolean) => ({ plan: { limits: { products: 1, staffLogins: 1, themes: 1, allPages: false, versionHistory: false, whatsapp: false, fullReports } }, planOverrides: {} });
    expect(allowedRanges(plan(false))).toEqual([7, 30]);
    expect(readRange(plan(false), "365")).toBe(30);
    expect(readRange(plan(true), "365")).toBe(365);
    expect(readRange(plan(true), "__proto__")).toBe(30);
  });
});

describe("the orders file", () => {
  it("has one line for each order and cannot run formulas", async () => {
    const lines = (await ordersCsv(shop.id, 7, NOW)).trim().split("\r\n");
    expect(lines).toHaveLength(5);
    expect(lines[1]).toMatch(/^\d+,2026-02-25,CANCELLED/);
    expect(lines.join("\n")).toContain("'=HYPERLINK(1)");
    expect(csvCell('a "b", c')).toBe('"a ""b"", c"');
    expect(csvCell(-5)).toBe("-5");
  });
});

describe("running low", () => {
  it("lists what is on sale and nearly gone", async () => {
    const low = await lowStock(shop.id);
    expect(low.count).toBe(1);
    expect(low.items[0]).toMatchObject({ stock: 2, colour: "Blue" });
    expect((await listProducts(shop.id, { stock: "low" })).products.map((p) => p.title)).toEqual(["Draft", "Saree"]);
    expect((await listProducts(shop.id, { stock: "out" })).products.map((p) => p.title)).toEqual(["Draft"]);
  });
});
