import { randomUUID } from "node:crypto";
import { createClient, disconnectDb, withStore } from "@fashionos/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createProduct, deleteProduct, getProduct, requireShop, type Shop } from "../src/catalogue";
import { paymentChoices, paymentWords } from "../src/checkout-rules";
import { bestsellerIds, cancelOwnOrder, changePayment, getOrder, placeOrder, setShipping, updateOrderStatus } from "../src/orders";
import { createStore } from "../src/stores";

const admin = createClient(process.env.TEST_ADMIN_URL!);
const slug = `pay-${Date.now().toString(36)}`;
let shop: Shop;
let item: { productId: string; variantId: string };
let phone = 9100000000;

const buy = (payment?: string, checkoutKey: string = randomUUID(), more: { couponCode?: string; expectedTotalPaise?: number } = {}) => placeOrder({
  storeId: shop.id, lines: [{ variantId: item.variantId, quantity: 1 }], checkoutKey, expectedTotalPaise: 50000, payment,
  address: { name: "Asha", phone: String(phone++), address: "12 Main Road", city: "Madurai", state: "Tamil Nadu", pincode: "625001" },
  ...more,
});
const stock = async () => (await getProduct(shop.id, item.productId))!.variants[0]!.stock;

beforeAll(async () => {
  for (const id of [slug, `${slug}-staff`]) await admin.user.create({ data: { id, name: "o", email: `${id}@example.test` } });
  await createStore(slug, { name: "Pay", slug });
  shop = await requireShop(slug, slug);
  await admin.membership.create({ data: { userId: `${slug}-staff`, storeId: shop.id, role: "MANAGER" } });
  const product = await createProduct(shop, { title: "Saree", status: "ACTIVE" }, { sku: "P1", price: "500", stock: 20 });
  item = { productId: product.id, variantId: (await getProduct(shop.id, product.id))!.variants[0]!.id };
});

afterAll(async () => {
  await admin.$disconnect();
  await disconnectDb();
});

const razorpay = "rzp_test_abcdefgh1234";
const choose = (change: { cod?: boolean; razorpay?: string }) => withStore(shop.id, (tx) => changePayment(tx, shop.id, change));
const saved = async () => (await admin.store.findUniqueOrThrow({ where: { id: shop.id } })).payment;

describe("what a shop takes", () => {
  it("is cash until the owner chooses, and never nothing", () => {
    // The last one is how a shop's own UPI ID was saved, which is no longer offered.
    for (const odd of [undefined, null, {}, "x", { cod: false }, { cod: false, upiId: "shop@okaxis" }]) expect(paymentChoices(odd)).toEqual(["COD"]);
    expect(paymentChoices({ cod: true, razorpay })).toEqual(["COD", "RAZORPAY"]);
    expect(paymentWords({ cod: false, razorpay }).title).toBe("Pay online");
  });

  it("is set with the delivery charge, by the owner alone", async () => {
    await expect(setShipping(`${slug}-staff`, slug, { flat: "0", cod: false })).rejects.toThrow("Only the owner");
    await expect(setShipping(slug, slug, { flat: "70", cod: false })).rejects.toThrow("Connect Razorpay");
    // Refused as a whole: the charge has not changed either.
    expect((await admin.store.findUniqueOrThrow({ where: { id: shop.id } })).shipping).toEqual({});
    await setShipping(`${slug}-staff`, slug, { flat: "0" });
    await choose({ razorpay });
    await setShipping(slug, slug, { flat: "0", cod: false });
    expect(await saved()).toEqual({ cod: false, razorpay });
  });

  it("keeps both when cash and Razorpay are changed at the same moment", async () => {
    await choose({ cod: true, razorpay: "" });
    await Promise.all([choose({ razorpay }), choose({ cod: false })]);
    expect(await saved()).toEqual({ cod: false, razorpay });
  });
});

describe("paying online", () => {
  it("is refused for what the shop does not offer", async () => {
    const before = await stock();
    for (const not of ["COD", "UPI", ""]) await expect(buy(not)).rejects.toThrow("Choose again");
    await choose({ cod: true, razorpay: "" });
    await expect(buy("RAZORPAY")).rejects.toThrow("Choose again");
    await choose({ cod: false, razorpay });
    expect(await stock()).toBe(before);
  });

  it("keeps the items aside, and no seller can say that it is paid", async () => {
    const before = await stock();
    const { id } = await buy("RAZORPAY");
    expect(await stock()).toBe(before - 1);
    for (const next of ["CONFIRMED", "PACKED"] as const) await expect(updateOrderStatus(slug, slug, id, next)).rejects.toThrow("already changed");
    expect(await bestsellerIds(shop.id)).toEqual([]);
    await cancelOwnOrder(shop.id, id);
    expect(await stock()).toBe(before);
  });

  it("asks for nothing when a discount covers it all", async () => {
    await admin.coupon.create({ data: { storeId: shop.id, code: "ALLFREE", type: "FLAT", value: 50000 } });
    const before = await stock();
    const { id } = await buy("RAZORPAY", randomUUID(), { couponCode: "ALLFREE", expectedTotalPaise: 0 });
    expect(await getOrder(shop.id, id)).toMatchObject({ status: "CONFIRMED", totalPaise: 0, paidAt: null });
    await cancelOwnOrder(shop.id, id);
    expect(await stock()).toBe(before);
  });
});

it("keeps an order whose product is deleted, and it can still be cancelled", async () => {
  await choose({ cod: true });
  const { id } = await buy("COD");
  await updateOrderStatus(slug, slug, id, "PACKED");
  expect(await bestsellerIds(shop.id)).toEqual([item.productId]);
  await deleteProduct(shop, item.productId);
  const kept = (await getOrder(shop.id, id))!;
  expect(kept.items[0]).toMatchObject({ title: "Saree", unitPricePaise: 50000, productId: null, variantId: null });
  await updateOrderStatus(slug, slug, id, "CANCELLED");
  expect((await getOrder(shop.id, id))!.status).toBe("CANCELLED");
});
