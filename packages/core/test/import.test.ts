import { createClient, disconnectDb } from "@fashionos/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createProduct, listProducts, requireShop, type Shop } from "../src/catalogue";
import { checkImport, importExample, importProducts, MAX_IMPORT_PRODUCTS, readSheet } from "../src/import";
import { createStore } from "../src/stores";

const admin = createClient(process.env.TEST_ADMIN_URL!);
const slug = `import-${Date.now().toString(36)}`;
let shop: Shop;

beforeAll(async () => {
  await admin.user.create({ data: { id: slug, name: "s", email: `${slug}@example.test` } });
  await createStore(slug, { name: "Import", slug });
  shop = await requireShop(slug, slug);
});
afterAll(async () => {
  await admin.$disconnect();
  await disconnectDb();
});

const errors = async (text: string) => (await checkImport(shop, text)).errors.map((e) => `${e.line}: ${e.message}`);

describe("adding products from a file", () => {
  it("reads commas, semicolons, tabs, quotes and line breaks inside cells", () => {
    expect(readSheet('\uFEFFa,b\r\n"x, ""y""\nz",2')).toEqual([["a", "b"], ['x, "y"\nz', "2"]]);
    expect(readSheet("a;b\n1,5;2")).toEqual([["a", "b"], ["1,5", "2"]]);
    expect(readSheet("a\tb\n5\" wide\t2")).toEqual([["a", "b"], ['5" wide', "2"]]);
  });

  it("adds our own example, and leaves it alone the second time", async () => {
    const check = await checkImport(shop, importExample);
    expect(check).toEqual({ products: [{ title: "Anarkali kurti", options: 3, category: "Kurtis" }, { title: "Silk dupatta", options: 1, category: "Dupattas" }], skipped: [], newCategories: ["Kurtis", "Dupattas"], errors: [] });
    expect(await listProducts(shop.id).then((p) => p.products.length)).toBe(0);

    expect(await importProducts(shop, importExample, true)).toBe(2);
    const { products } = await listProducts(shop.id);
    expect(products.map((p) => p.title)).toEqual(["Anarkali kurti", "Silk dupatta"]);
    expect(products[0]).toMatchObject({ status: "ACTIVE", code: "AK-1", minPricePaise: 149900, category: { name: "Kurtis" } });
    const navy = products[0]!.variants.find((v) => v.size === "L")!;
    expect(navy).toMatchObject({ colour: "Navy", colourHex: "#172554", stock: 3, pricePaise: 159900, mrpPaise: 199900 });
    expect(products[1]!.code).toMatch(/^P\d+$/);

    expect(await checkImport(shop, importExample)).toMatchObject({ products: [], skipped: ["Anarkali kurti", "Silk dupatta"], errors: [] });
    expect(await importProducts(shop, importExample, true)).toBe(0);
  });

  it("takes several sizes in one cell, a blank name for the line above, and prices as people type them", async () => {
    const text = "Product Name\tSelling price\tQty\tSizes\tColor\nCotton saree\t₹1,299/-\t4\tS, M\tRed, Blue\n\t\t2\tL\tRed";
    expect(await checkImport(shop, text)).toMatchObject({ products: [{ title: "Cotton saree", options: 5 }], errors: [] });
    await importProducts(shop, text, false);
    const saree = (await listProducts(shop.id)).products.find((p) => p.title === "Cotton saree")!;
    expect(saree.status).toBe("DRAFT");
    expect(saree.variants.every((v) => v.pricePaise === 129900)).toBe(true);
  });

  it("names the line of every mistake and then saves nothing", async () => {
    const text = ["Name,Price,MRP,Stock,Size,SKU", "Gown,abc,,1,S,", "Gown,500,400,1,M,", "Gown,500,,,L,", "Gown,500,,2,XL,X1", "Gown,500,,2,xl,X2", "Top,500,,2,,X1", ",,,,,", "A,10,,1,,"].join("\n");
    expect(await errors(text)).toEqual([
      "2: Enter a price such as 1299 or 1299.50", "3: MRP cannot be less than the selling price", "4: Enter the stock count",
      "6: xl is listed twice for Gown", "7: The SKU X1 is used twice", "9: Enter a product name",
    ]);
    const before = (await listProducts(shop.id)).products.length;
    await expect(importProducts(shop, text, true)).rejects.toThrow("Check the file again");
    expect((await listProducts(shop.id)).products.length).toBe(before);
    await expect(checkImport(shop, "")).rejects.toThrow("Choose a file");
    await expect(checkImport(shop, "PK\u0003\u0004")).rejects.toThrow("Excel file");
    await expect(checkImport(shop, "Name,Size\nA,S")).rejects.toThrow("Missing: price, stock");
    await expect(checkImport(shop, "Name,Price,Stock\n")).rejects.toThrow("no products");
  });

  it("respects codes and SKUs already in the shop", async () => {
    await createProduct(shop, { title: "Old one", code: "OLD" }, [{ sku: "OLD-1", price: "10", stock: "1" }]);
    expect(await errors("Name,Price,Stock,Code,SKU\nNew one,10,1,OLD,\nOther,10,1,,OLD-1")).toEqual(["2: Old one already has the code OLD", "3: The SKU OLD-1 is already used in your shop"]);
    // One name, two codes: two products.
    expect((await checkImport(shop, "Name,Price,Stock,Code\nTwin,10,1,T1\nTwin,10,1,T2")).products).toHaveLength(2);
  });

  it("keeps to the plan, and to what one save can hold", async () => {
    const many = (n: number) => `Name,Price,Stock,Size\n${Array.from({ length: n }, (_, i) => `Bulk ${i},10,1,"S, M, L, XL"`).join("\n")}`;
    await expect(checkImport(shop, many(MAX_IMPORT_PRODUCTS + 1))).rejects.toThrow("at most 500 products");
    expect((await errors(many(MAX_IMPORT_PRODUCTS)))[0]).toMatch(/^0: Your plan allows \d+ products\. You have 4/);
    await admin.store.update({ where: { id: shop.id }, data: { planOverrides: { products: -1 } } });
    shop = await requireShop(slug, slug);
    expect(await importProducts(shop, many(MAX_IMPORT_PRODUCTS), true)).toBe(500);
    expect(await admin.variant.count({ where: { storeId: shop.id, sku: { startsWith: "SKU-" } } })).toBeGreaterThanOrEqual(2000);
  }, 20_000);
});
