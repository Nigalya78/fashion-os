import { randomUUID } from "node:crypto";
import { createClient, disconnectDb } from "@fashionos/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createProduct, getProduct, requireShop, type Shop } from "../src/catalogue";
import { answerReturn, cancelOwnOrder, getOrder, placeCodOrder, requestReturn, setTracking, updateOrderStatus } from "../src/orders";
import { changeShopperPassword, changeShopperWishlist, claimOrder, createShopperReset, findShopper, listShopperOrders, ownsOrder, renameShopper, resetShopperPassword, saveShopperAddress, shopperSignIn, shopperSignOut, shopperSignUp } from "../src/shoppers";
import { listNewAccounts } from "../src/customers";
import { createStore } from "../src/stores";

const admin = createClient(process.env.TEST_ADMIN_URL!);
const slug = `shp-${Date.now().toString(36)}`;
let shop: Shop;
let other: Shop;
let variantId: string;
let productId: string;
const who = { name: "Meena", phone: "9876500001", password: "long-enough" };
const address = { name: "Meena", phone: who.phone, address: "12 Main Road", city: "Madurai", state: "Tamil Nadu", pincode: "625001" };
const order = (accountId?: string) => placeCodOrder({ storeId: shop.id, lines: [{ variantId, quantity: 1 }], address, checkoutKey: randomUUID(), expectedTotalPaise: 50000, accountId });
const stock = async () => (await getProduct(shop.id, productId))!.variants[0]!.stock;

beforeAll(async () => {
  for (const id of [slug, `${slug}-b`]) {
    await admin.user.create({ data: { id, name: "o", email: `${id}@example.test` } });
    await createStore(id, { name: "Shoppers", slug: id });
  }
  shop = await requireShop(slug, slug);
  other = await requireShop(`${slug}-b`, `${slug}-b`);
  productId = (await createProduct(shop, { title: "Saree", status: "ACTIVE" }, { sku: "SH1", price: "500", stock: 20 })).id;
  variantId = (await getProduct(shop.id, productId))!.variants[0]!.id;
});
afterAll(async () => {
  await admin.$disconnect();
  await disconnectDb();
});

describe("shopper accounts", () => {
  it("signs up, in and out, in one shop only", async () => {
    const token = await shopperSignUp(shop.id, { ...who, phone: "+91 98765 00001" });
    expect(await findShopper(shop.id, token)).toMatchObject({ name: "Meena", phone: who.phone });
    expect(await findShopper(other.id, token)).toBeNull();
    await expect(shopperSignUp(shop.id, who)).rejects.toThrow("already has an account");
    await expect(shopperSignIn(shop.id, who.phone, "wrong-password")).rejects.toThrow("not right");
    await expect(shopperSignIn(other.id, who.phone, who.password)).rejects.toThrow("not right");
    const second = await shopperSignIn(shop.id, who.phone, who.password);
    await shopperSignOut(shop.id, second);
    expect(await findShopper(shop.id, second)).toBeNull();
    expect(await findShopper(shop.id, token)).not.toBeNull();
    for (const bad of [undefined, "", "x", "y".repeat(500)]) expect(await findShopper(shop.id, bad)).toBeNull();
    await expect(shopperSignUp(shop.id, { name: "A1", phone: "123", password: "short" })).rejects.toMatchObject({ fields: { phone: expect.any(String), password: expect.any(String) } });
  });

  it("never shows orders just because the phone number matches", async () => {
    const guest = await order();
    const account = (await findShopper(shop.id, await shopperSignIn(shop.id, who.phone, who.password)))!;
    expect(await listShopperOrders(shop.id, account.id)).toEqual({ orders: [], older: null });
    expect(await ownsOrder(shop.id, account.id, guest.id)).toBe(false);
    await claimOrder(shop.id, account.id, guest.id);
    const mine = await order(account.id);
    expect((await listShopperOrders(shop.id, account.id)).orders.map((o) => o.id)).toEqual([mine.id, guest.id]);
    const first = await listShopperOrders(shop.id, account.id, undefined, 1);
    expect(first).toMatchObject({ orders: [{ id: mine.id }], older: mine.number });
    expect(await listShopperOrders(shop.id, account.id, first.older!, 1)).toMatchObject({ orders: [{ id: guest.id }], older: null });
    // Someone else's order cannot be claimed.
    const thief = (await findShopper(shop.id, await shopperSignUp(shop.id, { ...who, phone: "9876500002" })))!;
    await claimOrder(shop.id, thief.id, mine.id);
    expect(await ownsOrder(shop.id, thief.id, mine.id)).toBe(false);
    await saveShopperAddress(shop.id, account.id, address);
    await expect(saveShopperAddress(shop.id, account.id, { ...address, pincode: "1" })).rejects.toThrow("pincode");
  });

  it("resets a password once, through the seller, and signs out other devices", async () => {
    const before = await shopperSignIn(shop.id, who.phone, who.password);
    await expect(createShopperReset(`${slug}-b`, slug, who.phone)).rejects.toThrow();
    const link = await createShopperReset(slug, slug, who.phone);
    await expect(resetShopperPassword(other.id, link, "another-one")).rejects.toThrow("expired");
    await expect(resetShopperPassword(shop.id, link, "short")).rejects.toThrow("at least");
    const after = await resetShopperPassword(shop.id, link, "another-one");
    expect(await findShopper(shop.id, after)).not.toBeNull();
    expect(await findShopper(shop.id, before)).toBeNull();
    await expect(resetShopperPassword(shop.id, link, "a-third-one")).rejects.toThrow("expired");
    await expect(shopperSignIn(shop.id, who.phone, who.password)).rejects.toThrow("not right");
  });
});

describe("account settings", () => {
  it("changes the name, and the password only with the current one", async () => {
    const phone = "9876500009";
    const here = await shopperSignUp(shop.id, { name: "Uma", phone, password: "first-password" });
    const elsewhere = await shopperSignIn(shop.id, phone, "first-password");
    const { id } = (await findShopper(shop.id, here))!;
    await renameShopper(shop.id, id, " Uma Devi ");
    expect(await findShopper(shop.id, here)).toMatchObject({ name: "Uma Devi" });
    await expect(renameShopper(shop.id, id, "7")).rejects.toThrow("name");
    await renameShopper(other.id, id, "Someone else");
    expect(await findShopper(shop.id, here)).toMatchObject({ name: "Uma Devi" });
    await expect(changeShopperPassword(shop.id, id, "not-it", "second-password")).rejects.toMatchObject({ fields: { current: expect.any(String) } });
    await expect(changeShopperPassword(shop.id, id, "first-password", "short")).rejects.toMatchObject({ fields: { password: expect.any(String) } });
    await expect(changeShopperPassword(other.id, id, "first-password", "second-password")).rejects.toThrow("not right");
    const link = await createShopperReset(slug, slug, phone);
    const now = await changeShopperPassword(shop.id, id, "first-password", "second-password");
    expect(await findShopper(shop.id, now)).not.toBeNull();
    for (const old of [here, elsewhere]) expect(await findShopper(shop.id, old)).toBeNull();
    await expect(resetShopperPassword(shop.id, link, "third-password")).rejects.toThrow("expired");
    await shopperSignIn(shop.id, phone, "second-password");
  });
});

describe("saved wishlist", () => {
  it("keeps every device's changes, newest first, within one shop", async () => {
    const token = await shopperSignUp(shop.id, { name: "Rani", phone: "9876500010", password: "long-enough" });
    const { id, wishlist } = (await findShopper(shop.id, token))!;
    expect(wishlist).toEqual([]);
    const list = async () => (await findShopper(shop.id, token))!.wishlist;
    await changeShopperWishlist(shop.id, id, ["a", "b"]);
    await changeShopperWishlist(shop.id, id, ["c", "a", "not an id!"]);
    expect(await list()).toEqual(["c", "a", "b"]);
    await changeShopperWishlist(shop.id, id, [], ["a"]);
    await changeShopperWishlist(other.id, id, ["elsewhere"]);
    expect(await list()).toEqual(["c", "b"]);
    await Promise.all(["d", "e", "f"].map((x) => changeShopperWishlist(shop.id, id, [x])));
    expect((await list()).sort()).toEqual(["b", "c", "d", "e", "f"]);
    await changeShopperWishlist(shop.id, id, Array.from({ length: 70 }, (_, i) => `n${i}`));
    expect(await list()).toHaveLength(60);
  });
});

describe("accounts without an order", () => {
  it("are listed for the seller until they order", async () => {
    await shopperSignUp(shop.id, { name: "Kala", phone: "9876500003", password: "long-enough" });
    expect((await listNewAccounts(shop.id)).map((a) => a.phone)).toContain("9876500003");
    expect((await listNewAccounts(shop.id)).map((a) => a.phone)).not.toContain(who.phone);
    expect(await listNewAccounts(shop.id, "500003")).toHaveLength(1);
    expect(await listNewAccounts(shop.id, "%")).toEqual([]);
    expect(await listNewAccounts(other.id)).toEqual([]);
  });

  it("cannot be signed in with a password that a reset is replacing", async () => {
    const phone = "9876500003";
    for (let i = 0; i < 4; i++) {
      const [old, next] = [i ? `password-${i - 1}` : "long-enough", `password-${i}`];
      const link = await createShopperReset(slug, slug, phone);
      const [signIn, reset] = await Promise.allSettled([shopperSignIn(shop.id, phone, old), resetShopperPassword(shop.id, link, next)]);
      if (reset.status === "rejected") throw reset.reason;
      expect(await findShopper(shop.id, reset.value)).not.toBeNull();
      if (signIn.status === "fulfilled") expect(await findShopper(shop.id, signIn.value)).toBeNull();
      else expect(String(signIn.reason)).toContain("not right");
    }
  });
});

describe("a shopper's own order", () => {
  it("can be cancelled until it is packed, returning the stock once", async () => {
    const before = await stock();
    const first = await order();
    await cancelOwnOrder(shop.id, first.id);
    expect(await stock()).toBe(before);
    await expect(cancelOwnOrder(shop.id, first.id)).rejects.toThrow("already changed");
    expect(await stock()).toBe(before);
    const second = await order();
    await expect(setTracking(slug, slug, second.id, "DTDC", "D123")).rejects.toThrow("packed first");
    await updateOrderStatus(slug, slug, second.id, "PACKED");
    await expect(cancelOwnOrder(shop.id, second.id)).rejects.toThrow("already changed");
    await expect(cancelOwnOrder(other.id, second.id)).rejects.toThrow("already changed");
    await setTracking(slug, slug, second.id, "DTDC", "D123");
    expect(await getOrder(shop.id, second.id)).toMatchObject({ courier: "DTDC", trackingCode: "D123" });
    expect(() => setTracking(slug, slug, second.id, "DTDC", "<b>")).toThrow("letters");
  });

  it("can be returned after delivery, and restocks when it arrives back", async () => {
    const before = await stock();
    const { id } = await order();
    await expect(requestReturn(shop.id, id, "Too small for me")).rejects.toThrow("cannot be returned");
    for (const status of ["PACKED", "SHIPPED", "DELIVERED"] as const) await updateOrderStatus(slug, slug, id, status);
    await expect(requestReturn(shop.id, id, "no")).rejects.toThrow("5 to 500");
    await requestReturn(shop.id, id, "Too small for me");
    await expect(requestReturn(shop.id, id, "Asking again")).rejects.toThrow("cannot be returned");
    await expect(answerReturn(slug, slug, id, "RETURNED")).rejects.toThrow("already changed");
    await answerReturn(slug, slug, id, "APPROVED");
    await expect(answerReturn(slug, slug, id, "DECLINED")).rejects.toThrow("already changed");
    expect(await stock()).toBe(before - 1);
    await answerReturn(slug, slug, id, "RETURNED");
    expect(await stock()).toBe(before);
    expect(await getOrder(shop.id, id)).toMatchObject({ status: "CANCELLED", returnStatus: "RETURNED" });
  });
});
