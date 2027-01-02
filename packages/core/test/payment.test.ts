import { randomUUID } from "node:crypto";
import { createClient, disconnectDb } from "@fashionos/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createProduct, deleteProduct, getProduct, requireShop, type Shop } from "../src/catalogue";
import { parsePayment, paymentChoices, paymentWords, upiLink } from "../src/checkout-rules";
import { bestsellerIds, cancelOwnOrder, getOrder, givePaymentRef, placeOrder, setPayment, updateOrderStatus } from "../src/orders";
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

describe("what a shop takes", () => {
  it("is cash until the owner chooses, and never nothing", () => {
    for (const odd of [undefined, null, {}, "x", { cod: false }, { cod: false, upiId: "not one" }]) expect(paymentChoices(odd)).toEqual(["COD"]);
    expect(paymentChoices({ cod: true, upiId: "shop@okaxis" })).toEqual(["COD", "UPI"]);
    expect(paymentWords({ cod: false, upiId: "shop@okaxis" }).title).toBe("Pay by UPI");
  });

  it("fills in the payment app", () => {
    const link = upiLink(parsePayment({ upiId: "shop@okaxis", upiName: "Asha & Co" }), "Pay", 109950, 1001);
    expect(link).toBe("upi://pay?pa=shop@okaxis&pn=Asha%20%26%20Co&am=1099.50&cu=INR&tn=Order%201001");
  });

  it("is set by the owner alone, with something to pay by", async () => {
    await expect(setPayment(`${slug}-staff`, slug, { cod: false, upiId: "mine@okaxis" })).rejects.toThrow("Only the owner");
    await expect(setPayment(slug, slug, { cod: false })).rejects.toThrow("so people can order");
    await expect(setPayment(slug, slug, { cod: true, upiId: "9876543210" })).rejects.toThrow("not a UPI ID");
  });
});

describe("paying by UPI", () => {
  it("is refused until the shop offers it, and cash once it does not", async () => {
    await expect(buy("UPI")).rejects.toThrow("Choose again");
    await setPayment(slug, slug, { cod: false, upiId: "shop@okaxis" });
    const before = await stock();
    await expect(buy("COD")).rejects.toThrow("Choose again");
    await expect(buy("RAZORPAY")).rejects.toThrow("Choose again");
    expect(await stock()).toBe(before);
  });

  it("keeps the items aside and cannot be packed until the seller has the money", async () => {
    const before = await stock();
    const { id } = await buy("UPI");
    expect(await stock()).toBe(before - 1);
    await expect(updateOrderStatus(slug, slug, id, "PACKED")).rejects.toThrow("already changed");
    expect(await bestsellerIds(shop.id)).toEqual([]);
    await givePaymentRef(shop.id, id, " 4123 4567 8901 ");
    expect(await getOrder(shop.id, id)).toMatchObject({ status: "PENDING_PAYMENT", paymentRef: "412345678901", paidAt: null });
    await updateOrderStatus(slug, slug, id, "CONFIRMED");
    expect((await getOrder(shop.id, id))!.paidAt).toBeInstanceOf(Date);
    await expect(givePaymentRef(shop.id, id, "412345678902")).rejects.toThrow("not waiting");
    await expect(cancelOwnOrder(shop.id, id)).rejects.toThrow("already changed");
    await updateOrderStatus(slug, slug, id, "PACKED");
    expect(await bestsellerIds(shop.id)).toEqual([item.productId]);
  });

  it("takes a reference once, and only a real-looking one", async () => {
    const [a, b] = [await buy("UPI"), await buy("UPI")];
    for (const bad of ["", "123", "pay me!!!!"]) await expect(givePaymentRef(shop.id, a.id, bad)).rejects.toThrow("reference number");
    await givePaymentRef(shop.id, a.id, "500000000001");
    await givePaymentRef(shop.id, a.id, "500000000001");
    await expect(givePaymentRef(shop.id, b.id, "500000000001")).rejects.toThrow("another order");
  });

  it("asks for nothing when a discount covers it all", async () => {
    await admin.coupon.create({ data: { storeId: shop.id, code: "ALLFREE", type: "FLAT", value: 50000 } });
    const before = await stock();
    const { id } = await buy("UPI", randomUUID(), { couponCode: "ALLFREE", expectedTotalPaise: 0 });
    expect(await getOrder(shop.id, id)).toMatchObject({ status: "CONFIRMED", totalPaise: 0, paidAt: null });
    await cancelOwnOrder(shop.id, id);
    expect(await stock()).toBe(before);
  });

  it("can be cancelled by the shopper only before they say they paid", async () => {
    const before = await stock();
    const [a, b] = [await buy("UPI"), await buy("UPI")];
    await cancelOwnOrder(shop.id, a.id);
    await givePaymentRef(shop.id, b.id, "600000000001");
    await expect(cancelOwnOrder(shop.id, b.id)).rejects.toThrow("already changed");
    await updateOrderStatus(slug, slug, b.id, "CANCELLED");
    expect(await stock()).toBe(before);
  });

  it("keeps an order whose product is deleted, and it can still be cancelled", async () => {
    const { id } = await buy("UPI");
    await deleteProduct(shop, item.productId);
    const kept = (await getOrder(shop.id, id))!;
    expect(kept.items[0]).toMatchObject({ title: "Saree", unitPricePaise: 50000, productId: null, variantId: null });
    await updateOrderStatus(slug, slug, id, "CANCELLED");
    expect((await getOrder(shop.id, id))!.status).toBe("CANCELLED");
  });
});
