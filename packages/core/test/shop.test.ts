import { randomUUID } from "node:crypto";
import { createClient, disconnectDb } from "@fashionos/db";
import { paletteFrom, parseTheme } from "@fashionos/themes";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setAppearance } from "../src/appearance";
import { createProduct, duplicateProduct, findProductByCode, getActiveProduct, getProduct, listFacets, listProducts, requireShop, saveVariants, type Shop } from "../src/catalogue";
import { deleteBanner, saveBanner, saveHomeSettings, updateBanner } from "../src/home";
import { bannerState, homePoints, parseHome, priceSteps } from "../src/home-rules";
import { createCoupon, listCoupons, setCouponActive } from "../src/coupons";
import { couponDiscount } from "../src/coupon-rules";
import { listCustomers } from "../src/customers";
import { countOrders, findOrderForShopper, listOrders, placeOrder, priceCart, updateOrderStatus } from "../src/orders";
import { setShopLimits, setShopPlan, setShopStatus } from "../src/platform";
import { getLimits, monthlyPrice } from "../src/plans";
import { updateProfile } from "../src/profile";
import { parseProfile } from "../src/profile-rules";
import { createStore, findMembership } from "../src/stores";
import { acceptInvite, createInvite, findInvite, listTeam, removeMember } from "../src/team";

const admin = createClient(process.env.TEST_ADMIN_URL!);
const run = Date.now().toString(36);
const slug = `shop-${run}`;
const owner = slug;
const helper = `${slug}-helper`;
let shop: Shop;

beforeAll(async () => {
  for (const id of [owner, helper]) await admin.user.create({ data: { id, name: "s", email: `${id}@example.test` } });
  await createStore(owner, { name: "Shop", slug });
  shop = await requireShop(owner, slug);
});

afterAll(async () => {
  await admin.$disconnect();
  await disconnectDb();
});

async function product() {
  const made = await createProduct(shop, { title: `Kurti ${randomUUID()}`, status: "ACTIVE" }, [
    { sku: `A-${randomUUID()}`, price: "1000", stock: "5", size: "M", colour: "Red" },
    { sku: `B-${randomUUID()}`, price: "1000", stock: "5", size: "L", colour: "Red" },
  ]);
  return (await getProduct(shop.id, made.id))!;
}
const edit = (v: { id: string; sku: string; size: string; colour: string }, stock: string) =>
  ({ id: v.id, sku: v.sku, size: v.size, colour: v.colour, price: "900", stock, previousStock: "5" });

describe("sizes saved together and copies", () => {
  it("saves every row, or none", async () => {
    const item = await product();
    const [a, b] = item.variants;
    await expect(saveVariants(shop, item.id, [edit(a!, "7"), edit(b!, "-1")])).rejects.toThrow("negative");
    await expect(saveVariants(shop, item.id, [edit(a!, "7"), { ...edit(b!, "3"), size: a!.size }])).rejects.toThrow("twice");
    expect((await getProduct(shop.id, item.id))!.variants.map((v) => v.stock)).toEqual([5, 5]);
    await saveVariants(shop, item.id, [edit(a!, "7"), edit(b!, "3")]);
    expect((await getProduct(shop.id, item.id))!.variants.map((v) => v.stock).sort()).toEqual([3, 7]);
  });

  it("moves an item code from one row to another in one save", async () => {
    const item = await product();
    // Listed with the higher id first, so writing in id order would collide.
    const [low, high] = [...item.variants].sort((a, b) => (a.id < b.id ? -1 : 1));
    const freed = high!.sku;
    await saveVariants(shop, item.id, [{ ...edit(high!, "5"), sku: `C-${randomUUID()}` }, { ...edit(low!, "5"), sku: freed }]);
    expect((await getProduct(shop.id, item.id))!.variants.find((v) => v.id === low!.id)!.sku).toBe(freed);
  });

  it("copies a product as a hidden draft with no stock", async () => {
    const item = await product();
    const copy = (await getProduct(shop.id, (await duplicateProduct(shop, item.id)).id))!;
    expect(copy.status).toBe("DRAFT");
    expect(copy.variants).toHaveLength(2);
    expect(copy.variants.every((v) => v.stock === 0)).toBe(true);
    await duplicateProduct(shop, item.id); // a second copy needs its own SKUs
  });
});

describe("discount codes, tracking and customers", () => {
  it("never discounts more than the items", () => {
    expect(couponDiscount({ type: "FLAT", value: 500, minOrderPaise: 0 }, 300)).toBe(300);
    expect(couponDiscount({ type: "PERCENT", value: 10, minOrderPaise: 1000 }, 999)).toBe(0);
  });

  it("applies a code once per order, stops at its limit and gives it back on cancel", async () => {
    await createCoupon(shop, { code: "new 10", type: "PERCENT", value: "10", usageLimit: "1" });
    await expect(createCoupon(shop, { code: "NEW10", type: "FLAT", value: "50" })).rejects.toThrow("already");
    const lines = [{ variantId: (await product()).variants[0]!.id, quantity: 2 }];
    const cart = await priceCart(shop.id, {}, lines, "New10");
    expect([cart.coupon, cart.discountPaise, cart.totalPaise]).toEqual(["NEW10", 20000, 180000]);

    const address = { name: "Asha", phone: "9876501234", address: "12 Main Road", city: "Salem", state: "Tamil Nadu", pincode: "636001" };
    const place = () => placeOrder({ storeId: shop.id, lines, address, checkoutKey: randomUUID(), expectedTotalPaise: 180000, couponCode: "NEW10" });
    const order = await place();
    expect(order.discountPaise).toBe(20000);
    await expect(place()).rejects.toThrow("used up");

    expect((await findOrderForShopper(shop.id, `#${order.number}`, "+91 98765 01234"))?.id).toBe(order.id);
    expect(await findOrderForShopper(shop.id, String(order.number), "9876500000")).toBeNull();
    expect((await listOrders(shop.id, undefined, 10, { search: "9876501234" })).orders).toHaveLength(1);
    expect((await listOrders(shop.id, undefined, 10, { status: "SHIPPED" })).orders).toHaveLength(0);
    expect((await countOrders(shop.id)).CONFIRMED).toBe(1);
    expect((await listCustomers(shop.id)).customers[0]).toMatchObject({ orders: 1, spentPaise: 180000 });

    await updateOrderStatus(owner, slug, order.id, "CANCELLED");
    expect((await listCoupons(shop.id))[0]?.usedCount).toBe(0);
    await setCouponActive(shop, (await listCoupons(shop.id))[0]!.id, false);
    expect((await priceCart(shop.id, {}, lines, "NEW10")).couponError).toContain("not valid");
  });
});

describe("shop details and staff", () => {
  it("cleans what the owner types and refuses outsiders", async () => {
    const details = { name: "Priya Boutique", phone: "+91 98765-43210", instagram: "https://instagram.com/priya.styles/" };
    await expect(updateProfile(helper, slug, details)).rejects.toThrow("cannot");
    await expect(updateProfile(owner, slug, { ...details, instagram: "javascript:alert(1)" })).rejects.toThrow("Instagram");
    await updateProfile(owner, slug, details);
    const saved = (await findMembership(owner, slug))!.store;
    expect(parseProfile(saved.profile)).toMatchObject({ phone: "9876543210", instagram: "priya.styles", logoKey: "" });
    expect(saved.name).toBe("Priya Boutique");
  });

  it("lets an invite link be used once, within the plan's limit", async () => {
    await admin.store.update({ where: { id: shop.id }, data: { planOverrides: { staffLogins: 1 } } });
    const token = await createInvite(owner, slug, "STAFF");
    await expect(createInvite(owner, slug, "STAFF")).rejects.toThrow("plan allows 1");
    await expect(createInvite(helper, slug, "STAFF")).rejects.toThrow("owner");
    expect(await findInvite("wrong")).toBeNull();
    expect(await acceptInvite(helper, token)).toBe(slug);
    await expect(acceptInvite(helper, token)).rejects.toThrow("already used");
    await expect(listTeam(helper, slug)).rejects.toThrow("owner");
    const member = (await listTeam(owner, slug)).members.find((m) => m.userId === helper)!;
    await removeMember(owner, slug, member.id);
    expect(await findMembership(helper, slug)).toBeNull();
  });
});

describe("variant types", () => {
  it("creates only the ticked combinations and hides switched-off ones from shoppers", async () => {
    const made = await createProduct(shop, { title: "Silk saree", status: "ACTIVE", optionName: "Blouse" }, [
      { price: "3000", stock: "2", colour: "Teal", extra: "With blouse" },
      { price: "2500", stock: "0", colour: "Teal", extra: "Without blouse" },
      { price: "100", stock: "1", colour: "Plum", extra: "With blouse", isActive: false },
    ]);
    const all = (await getProduct(shop.id, made.id))!;
    expect(all.variants).toHaveLength(2);
    expect(new Set(all.variants.map((v) => v.sku)).size).toBe(2);
    expect(all.minPricePaise).toBe(250000);

    const cheap = all.variants.find((v) => v.extra === "Without blouse")!;
    await saveVariants(shop, made.id, all.variants.map((v) => ({
      id: v.id, colour: v.colour, extra: v.extra, price: String(v.pricePaise / 100), stock: String(v.stock), isActive: v.id !== cheap.id,
    })));
    expect((await getActiveProduct(shop.id, made.slug))!.variants.map((v) => v.extra)).toEqual(["With blouse"]);
    expect((await getProduct(shop.id, made.id))!.minPricePaise).toBe(300000);
    expect((await priceCart(shop.id, {}, [{ variantId: cheap.id, quantity: 1 }])).items).toHaveLength(0);

    const found = async (options: object) => (await listProducts(shop.id, { activeOnly: true, search: "Silk saree", ...options })).products.length;
    expect(await found({ colour: "teal", inStock: true, maxPricePaise: 300000 })).toBe(1);
    expect(await found({ colour: "Plum" })).toBe(0);
    expect(await found({ maxPricePaise: 200000 })).toBe(0);
    expect((await listFacets(shop.id)).colours.map((c) => c.name)).toContain("Teal");
  });
});

describe("product codes and search", () => {
  it("numbers products, keeps codes unique and finds them by code, name, category or colour", async () => {
    const item = { price: "500", stock: "1", colour: "Indigo" };
    const own = await createProduct(shop, { title: "Block print kurta", status: "ACTIVE", code: "krt-77" }, item);
    const numbered = await createProduct(shop, { title: "Plain stole", status: "ACTIVE" }, item);
    expect(own.code).toBe("KRT-77");
    expect(numbered.code).toMatch(/^P\d{4}$/);
    await expect(createProduct(shop, { title: "Copy cat", code: "KRT-77" }, item)).rejects.toThrow("code");

    const titles = async (search: string) => (await listProducts(shop.id, { activeOnly: true, search })).products.map((p) => p.title);
    expect(await titles("krt-77")).toEqual(["Block print kurta"]);
    expect(await titles("kurta block")).toEqual(["Block print kurta"]);
    expect(await titles("indigo stole")).toEqual(["Plain stole"]);
    expect(await titles("stole lehenga")).toEqual([]);
    expect((await findProductByCode(shop.id, " krt-77 "))?.slug).toBe(own.slug);
    expect(await findProductByCode(shop.id, "krt")).toBeNull();
  });
});

describe("home page and offers", () => {
  it("lets a manager run banners, and nobody else", async () => {
    const banner = { heading: "Festive sale", link: "/shop?offer=1", from: "2020-01-01" };
    await expect(saveBanner(helper, slug, "", banner)).rejects.toThrow("cannot change");
    await expect(saveBanner(owner, slug, "", { ...banner, link: "https://elsewhere.example" })).rejects.toThrow("Choose where");
    await expect(saveBanner(owner, slug, "", { ...banner, to: "2019-01-01" })).rejects.toThrow("before the first");
    const id = await saveBanner(owner, slug, "", banner);
    await saveHomeSettings(owner, slug, { announcement: "Free delivery", categories: "on", heroHeading: "  Aadi sale  ", point2Title: "Easy exchange" });
    await expect(saveHomeSettings(owner, slug, { heroButton: "x".repeat(25) })).rejects.toThrow("at most 24");
    const saved = async () => parseHome((await admin.store.findUniqueOrThrow({ where: { id: shop.id } })).home);
    let home = await saved();
    expect(home).toMatchObject({ announcement: "Free delivery", sections: { categories: true, offers: false } });
    expect(home.words).toMatchObject({ heroHeading: "Aadi sale", heroText: "" });
    // A box that is not on the form keeps its words; an empty one clears them.
    await saveHomeSettings(owner, slug, { announcement: "Free delivery", categories: "on", point2Title: "Easy exchange" });
    expect((await saved()).words.heroHeading).toBe("Aadi sale");
    await saveHomeSettings(owner, slug, { announcement: "Free delivery", categories: "on", heroHeading: "" });
    expect((await saved()).words).toMatchObject({ heroHeading: "", point2Title: "Easy exchange" });
    // A changed point shows what was typed; the others stay standard.
    expect(homePoints(home.words, "Free").slice(0, 2)).toEqual([{ title: "Delivery", text: "Free" }, { title: "Easy exchange", text: "" }]);
    expect(bannerState(home.banners[0]!, "2026-06-01")).toBe("live");
    expect(bannerState(home.banners[0]!, "2019-12-31")).toBe("upcoming");
    await updateBanner(owner, slug, id, "hide");
    home = await saved();
    expect(bannerState(home.banners[0]!)).toBe("hidden");
    await deleteBanner(owner, slug, id);
    expect((await saved()).banners).toEqual([]);
  });

  it("keeps the menu links that were ticked, and ignores anything unknown", async () => {
    await saveHomeSettings(owner, slug, { "menu-track": "on", "menu-offers": "on", "menu-evil": "on" });
    expect(parseHome((await admin.store.findUniqueOrThrow({ where: { id: shop.id } })).home).menu).toEqual(["offers", "track"]);
    expect(parseHome({ menu: "offers" }).menu).toEqual([]);
  });

  it("takes a seller's own colour and keeps it readable", async () => {
    const light = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a: string, b: string) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
    for (const colour of ["#ffffff", "#ffff00", "#ff0000", "#00ffcc", "#000000", "#ff69b4"]) {
      const made = paletteFrom(colour);
      expect(contrast(made.primaryColor, "#ffffff")).toBeGreaterThanOrEqual(4.5);
      expect(contrast(made.primaryColor, made.backgroundColor)).toBeGreaterThanOrEqual(4.5);
    }
    // A colour that is dark enough is left alone.
    expect(paletteFrom("#8f2a56").primaryColor).toBe("#8f2a56");

    const saved = async () => parseTheme((await admin.store.findUniqueOrThrow({ where: { id: shop.id } })).theme);
    await setAppearance(owner, slug, { palette: "own", colour: "#8f2a56", style: "soft", letters: "classic" });
    expect(await saved()).toMatchObject({ primaryColor: "#8f2a56", style: "soft", letters: "classic" });
    await expect(setAppearance(owner, slug, { palette: "own", style: "soft" })).rejects.toThrow("Pick your colour");
    await expect(setAppearance(owner, slug, { palette: "own", colour: "red;}", style: "soft" })).rejects.toThrow();
    await expect(setAppearance(helper, slug, { palette: "rose", style: "soft" })).rejects.toThrow("cannot change");
  });

  it("lists only products priced below their MRP", async () => {
    const full = await product();
    const cheap = await createProduct(shop, { title: `Offer ${randomUUID()}`, status: "ACTIVE" }, [{ sku: `O-${randomUUID()}`, price: "500", mrp: "900", stock: "2" }]);
    const ids = (await listProducts(shop.id, { activeOnly: true, onOffer: true })).products.map((p) => p.id);
    expect(ids).toContain(cheap.id);
    expect(ids).not.toContain(full.id);
  });
});

describe("new category from the product form", () => {
  it("is saved with the product, or not at all", async () => {
    const named = async (name: string) => admin.category.findMany({ where: { storeId: shop.id, name } });
    const row = () => [{ sku: `C-${randomUUID()}`, price: "100", stock: "1" }];
    const made = await createProduct(shop, { title: `Cat ${randomUUID()}`, categoryId: "new", newCategory: "Lehengas" }, row());
    expect((await named("Lehengas")).map((c) => c.id)).toEqual([made.categoryId]);
    // A taken product code refuses the product, so its new category must not stay.
    await expect(createProduct(shop, { title: "Again", code: made.code, categoryId: "new", newCategory: "Gowns" }, row())).rejects.toThrow("code");
    expect(await named("Gowns")).toEqual([]);
  });

  it("finds no orders for a search with no number in it", async () => {
    expect((await listOrders(shop.id, undefined, undefined, { search: "abc" })).orders).toEqual([]);
  });
});

describe("platform staff", () => {
  it("can change a shop, and nobody else can; every change is recorded", async () => {
    await expect(setShopStatus(owner, shop.id, "PAUSED", "test")).rejects.toThrow("Only FashionOS staff");
    const staff = `${slug}-staff`;
    await admin.user.create({ data: { id: staff, name: "s", email: `${staff}@example.test`, isPlatformAdmin: true } });
    await expect(setShopStatus(staff, shop.id, "PAUSED", "")).rejects.toThrow("why");
    await setShopStatus(staff, shop.id, "PAUSED", "Checking a complaint");
    await setShopStatus(staff, shop.id, "ACTIVE", "");
    await admin.store.update({ where: { id: shop.id }, data: { planOverrides: { lockedPricePaise: 29900, lockedUntil: new Date(Date.now() + 86_400_000).toISOString() } } });
    await setShopLimits(staff, shop.id, { products: "900", categories: "" });
    const saved = await admin.store.findUniqueOrThrow({ where: { id: shop.id }, include: { plan: true } });
    expect(saved.planOverrides).toMatchObject({ products: 900, lockedPricePaise: 29900 });
    expect(getLimits(saved).products).toBe(900);
    expect(monthlyPrice(saved)).toBe(29900);
    const growth = await admin.plan.findUniqueOrThrow({ where: { code: "growth" } });
    await setShopPlan(staff, shop.id, growth.id);
    const moved = await admin.store.findUniqueOrThrow({ where: { id: shop.id }, include: { plan: true } });
    expect(monthlyPrice(moved)).toBe(growth.pricePaise);
    expect(moved.planOverrides).toEqual({ products: 900 });
    expect(await admin.auditLog.count({ where: { storeId: shop.id, actorId: staff } })).toBe(4);
  });
});

describe("shop by price", () => {
  it("offers only limits that split the shop, and never a single one", () => {
    expect(priceSteps(30_000, 600_000)).toEqual([499, 999, 1999, 4999]);
    expect(priceSteps(80_000, 150_000)).toEqual([]);
    expect(priceSteps(80_000, 250_000)).toEqual([999, 1999]);
  });
});
