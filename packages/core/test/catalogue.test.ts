import { createClient, disconnectDb } from "@fashionos/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addVariants, createCategory, createProduct, deleteCategory, deleteVariant, getActiveProduct, getProduct,
  listCategories, listProducts, moveCategory, requireShop, rupeesToPaise, saveVariant, slugify, updateCategory,
  updateProduct, type Shop,
} from "../src/catalogue";
import { percentOff } from "../src/money";
import { createStore } from "../src/stores";

const admin = createClient(process.env.TEST_ADMIN_URL!);
const run = Date.now().toString(36);
let ownerId: string;
let shop: Shop;
let other: Shop;

async function makeShop(name: string) {
  const id = `${name}-${run}`;
  await admin.user.create({ data: { id, name, email: `${id}@example.test` } });
  await createStore(id, { name, slug: id });
  return { userId: id, shop: await requireShop(id, id) };
}

const item = (sku: string) => ({ sku, price: "999", stock: "5", size: "M", colour: "Red" });

beforeAll(async () => {
  ({ userId: ownerId, shop } = await makeShop("cata"));
  ({ shop: other } = await makeShop("catb"));
});

afterAll(async () => {
  await admin.$disconnect();
  await disconnectDb();
});

describe("catalogue", () => {
  it("parses prices and names", () => {
    expect(rupeesToPaise("1,299.5")).toBe(129950);
    expect(rupeesToPaise("0.29")).toBe(29);
    for (const bad of ["", "-1", "1.234", "abc"]) expect(() => rupeesToPaise(bad)).toThrow();
    expect(slugify("Silk Saree!! Red")).toBe("silk-saree-red");
    expect(slugify("பட்டு சேலை")).toBe("பட்டு-சேலை");
  });

  it("creates categories and products, giving repeated names distinct addresses", async () => {
    const silk = await createCategory(shop, "Silk");
    await expect(createCategory(shop, "silk")).rejects.toThrow("already");
    const first = await createProduct(shop, { title: "Kanchi", categoryId: silk.id, status: "ACTIVE" }, item("K1"));
    const second = await createProduct(shop, { title: "Kanchi" }, item("K2"));
    expect([first.slug, second.slug]).toEqual(["kanchi", "kanchi-2"]);
    expect((await listCategories(shop.id))[0]?._count.products).toBe(1);

    await deleteCategory(shop, silk.id);
    expect((await getProduct(shop.id, first.id))?.categoryId).toBeNull();
  });

  it("shows shoppers active products only", async () => {
    const { products } = await listProducts(shop.id, { activeOnly: true });
    expect(products.map((p) => p.slug)).toEqual(["kanchi"]);
    expect(await getActiveProduct(shop.id, "kanchi-2")).toBeNull();
  });

  it("keeps SKUs unique and keeps at least one item per product", async () => {
    const product = (await getActiveProduct(shop.id, "kanchi"))!;
    await expect(saveVariant(shop, product.id, item("K2"))).rejects.toThrow("SKU");
    await expect(deleteVariant(shop, product.id, product.variants[0]!.id)).rejects.toThrow("at least one");
    await saveVariant(shop, product.id, { ...item("K1"), stock: "0" }, product.variants[0]!.id);
    expect((await getProduct(shop.id, product.id))?.variants[0]?.stock).toBe(0);
  });

  it("enforces the plan's product limit, even for simultaneous saves", async () => {
    const limited = { ...shop, planOverrides: { products: 3 } };
    const results = await Promise.allSettled([
      createProduct(limited, { title: "Three" }, item("L1")),
      createProduct(limited, { title: "Four" }, item("L2")),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);

    const { products } = await listProducts(shop.id);
    const spare = products[0]!;
    await updateProduct(limited, spare.id, { title: spare.title, status: "ARCHIVED" });
    await createProduct(limited, { title: "Five" }, item("L3"));
    await expect(updateProduct(limited, spare.id, { title: spare.title, status: "DRAFT" })).rejects.toThrow("plan allows");
  });

  it("never touches another shop's catalogue", async () => {
    const product = (await getActiveProduct(shop.id, "kanchi"))!;
    const category = await createCategory(shop, "Cotton");
    await expect(updateProduct(other, product.id, { title: "Stolen" })).rejects.toThrow("not found");
    await expect(saveVariant(other, product.id, item("X"))).rejects.toThrow("not found");
    await expect(createProduct(other, { title: "Mine", categoryId: category.id }, item("Y"))).rejects.toThrow("category");
    await deleteCategory(other, category.id);
    expect((await listCategories(shop.id)).map((c) => c.name)).toContain("Cotton");
    expect((await listProducts(other.id)).products).toEqual([]);
    await expect(requireShop(ownerId, `catb-${run}`)).rejects.toThrow("not found");
  });

  it("pages through products by cursor without repeats", async () => {
    for (let i = 0; i < 30; i++) {
      await createProduct(other, { title: `P${i}`, status: "ACTIVE" }, item(`P${i}`));
    }
    const first = await listProducts(other.id);
    const second = await listProducts(other.id, { cursor: first.nextCursor! });
    expect([first.products.length, second.products.length, second.nextCursor]).toEqual([24, 6, null]);
    expect(new Set([...first.products, ...second.products].map((p) => p.id)).size).toBe(30);
  });
});

describe("catalogue input", () => {
  it("rejects a free item, a repeated size and colour, and bad stock", async () => {
    const make = (input: object) => createProduct(shop, { title: "Checks" }, { ...item("CHK"), ...input });
    expect(() => make({ price: "0" })).toThrow("more than zero");
    expect(() => make({ stock: "" })).toThrow("stock");
    expect(() => make({ stock: "-1" })).toThrow("negative");
    expect(() => make({ previousStock: "abc" })).toThrow("Reload");
    const product = await make({});
    await expect(saveVariant(shop, product.id, { ...item("CHK2"), colour: "red" })).rejects.toThrow("already has");
    await saveVariant(shop, product.id, { ...item("CHK2"), size: "L" });
  });
});

describe("sizes, size charts and categories", () => {
  let owner: Shop;
  beforeAll(async () => ({ shop: owner } = await makeShop("catc")));

  it("saves a batch of variants with MRP, all or nothing", async () => {
    const chart = JSON.stringify([{ size: "M", bust: 36 }]);
    const product = await createProduct(owner, { title: "Set", sizeChart: chart }, [
      { ...item("B1"), mrp: "1999", colourHex: "#aa0000" },
      { ...item("B2"), size: "L" },
    ]);
    const saved = (await getProduct(owner.id, product.id))!;
    expect(saved.sizeChart).toEqual([{ size: "M", bust: 36 }]);
    expect(saved.variants.map((v) => v.mrpPaise).sort()).toEqual([199900, null]);
    expect(percentOff(99900, 199900)).toBe(50);

    await expect(addVariants(owner, product.id, [{ ...item("B3"), size: "XL" }, { ...item("B4"), size: "l" }])).rejects.toThrow("already has");
    expect((await getProduct(owner.id, product.id))!.variants).toHaveLength(2);
    await expect(addVariants(shop, product.id, item("B5"))).rejects.toThrow("not found");
    await expect(addVariants(owner, product.id, [{ ...item("B6"), size: "S" }, { ...item("B6"), size: "XS" }])).rejects.toThrow("own SKU");
    expect(() => createProduct(owner, { title: "Low" }, { ...item("B7"), mrp: "1" })).toThrow("MRP");

    // A save without the chart keeps it.
    await updateProduct(owner, product.id, { title: "Set" });
    expect((await getProduct(owner.id, product.id))!.sizeChart).toHaveLength(1);
    await expect(updateProduct(owner, product.id, { title: "Set", sizeChart: "[{}]" })).rejects.toThrow();

    expect((await listProducts(owner.id, { search: "b2" })).products).toHaveLength(1);
    expect((await listProducts(owner.id, { search: "nothing" })).products).toHaveLength(0);
    expect((await listProducts(owner.id, { status: "ACTIVE" })).products).toHaveLength(0);
  });

  it("edits, hides and reorders categories", async () => {
    const a = await createCategory(owner, "Alpha");
    const b = await createCategory(owner, "Beta");
    const names = async (activeOnly = false) => (await listCategories(owner.id, { activeOnly })).map((c) => c.name);
    await moveCategory(owner, b.id, "up");
    expect(await names()).toEqual(["Beta", "Alpha"]);
    await updateCategory(owner, a.id, "Aari", { isVisible: false, description: "Hand work" });
    expect(await names(true)).toEqual(["Beta"]);
    await expect(updateCategory(owner, a.id, "beta", {})).rejects.toThrow("already");
    await expect(updateCategory(shop, a.id, "Mine", {})).rejects.toThrow("no longer exists");
  });
});
