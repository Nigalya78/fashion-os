// Server actions receive their ids from the browser, so they can be anything.
import { createClient, disconnectDb } from "@fashionos/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createCategory, createProduct, deleteCategory, deleteVariant, getProduct, listCategories,
  listProducts, requireShop, saveVariant, type Shop,
} from "../src/catalogue";
import { listOrders } from "../src/orders";
import { createStore } from "../src/stores";

const admin = createClient(process.env.TEST_ADMIN_URL!);
const id = `tam-${Date.now().toString(36)}`;
let shop: Shop;
let productId: string;
const item = (sku: string, size: string) => ({ sku, size, colour: "Red", price: "100", stock: "2" });
const variants = async () => (await getProduct(shop.id, productId))!.variants;

beforeAll(async () => {
  await admin.user.create({ data: { id, name: "Tam", email: `${id}@example.test` } });
  await createStore(id, { name: "Tamper", slug: id });
  shop = await requireShop(id, id);
  await createCategory(shop, "One");
  await createCategory(shop, "Two");
  productId = (await createProduct(shop, { title: "Thing" }, item("T1", "S"))).id;
  await saveVariant(shop, productId, item("T2", "M"));
});

afterAll(async () => {
  await admin.$disconnect();
  await disconnectDb();
});

describe("tampered ids", () => {
  const bad = [undefined, null, "", { not: "x" }] as unknown as string[];

  it("never widen a delete or an update", async () => {
    for (const value of bad) {
      await Promise.resolve().then(() => deleteCategory(shop, value)).catch(() => {});
      await Promise.resolve().then(() => deleteVariant(shop, productId, value)).catch(() => {});
      if (value) await Promise.resolve().then(() => saveVariant(shop, productId, item("T9", "XL"), value)).catch(() => {});
    }
    expect(await listCategories(shop.id)).toHaveLength(2);
    expect((await variants()).map((v) => v.sku).sort()).toEqual(["T1", "T2"]);
  });

  it("ignore a nonsense page cursor", async () => {
    const cursor = ["a", "b"] as unknown as string;
    expect((await listProducts(shop.id, { cursor })).products).toHaveLength(1);
    expect((await listOrders(shop.id, cursor)).orders).toEqual([]);
  });
});

describe("shop limit", () => {
  it("allows one shop per account", async () => {
    await expect(createStore(id, { name: "More", slug: `${id}-2` })).rejects.toThrow("already has a shop");
  });
});
