import { randomUUID } from "node:crypto";
import { createClient, disconnectDb } from "@fashionos/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createProduct, getProduct, requireShop, type Shop } from "../src/catalogue";
import { deliversTo, deliveryDays, parseShipping } from "../src/checkout-rules";
import { addReview, countWaiting, listMessages, listRatings, listReviews, productReviews, reviewableProducts, sendMessage, setMessageDone, setReviewStatus } from "../src/feedback";
import { placeCodOrder, setShipping, updateOrderStatus } from "../src/orders";
import { createStore } from "../src/stores";

const admin = createClient(process.env.TEST_ADMIN_URL!);
const slug = `fb-${Date.now().toString(36)}`;
let shop: Shop;
let other: Shop;
let productId: string;
let variantId: string;
const address = { name: "Meena Rajan", phone: "9876511111", address: "12 Main Road", city: "Madurai", state: "Tamil Nadu", pincode: "625001" };
const order = (pincode = "625001", checkoutKey: string = randomUUID(), name = address.name) => placeCodOrder({ storeId: shop.id, lines: [{ variantId, quantity: 1 }], address: { ...address, name, pincode }, checkoutKey, expectedTotalPaise: 50000 });

beforeAll(async () => {
  for (const id of [slug, `${slug}-b`]) {
    await admin.user.create({ data: { id, name: "o", email: `${id}@example.test` } });
    await createStore(id, { name: "Feedback", slug: id });
  }
  shop = await requireShop(slug, slug);
  other = await requireShop(`${slug}-b`, `${slug}-b`);
  productId = (await createProduct(shop, { title: "Saree", status: "ACTIVE" }, { sku: "FB1", price: "500", stock: 20 })).id;
  variantId = (await getProduct(shop.id, productId))!.variants[0]!.id;
});
afterAll(async () => {
  await admin.$disconnect();
  await disconnectDb();
});

describe("reviews", () => {
  it("come only from delivered orders, once, and show after approval", async () => {
    // A no-break space, as some keyboards type: the surname must still stay private.
    const { id } = await order(undefined, undefined, "Meena\u00a0Rajan");
    await expect(addReview(shop.id, id, productId, { rating: 5 })).rejects.toThrow();
    for (const status of ["PACKED", "SHIPPED", "DELIVERED"] as const) await updateOrderStatus(slug, slug, id, status);
    expect(await reviewableProducts(shop.id, id)).toEqual([{ productId, title: "Saree" }]);
    expect(await reviewableProducts(other.id, id)).toEqual([]);
    for (const rating of [0, 6, 2.5, undefined, "x"]) await expect(addReview(shop.id, id, productId, { rating })).rejects.toThrow("1 to 5");
    await addReview(shop.id, id, productId, { rating: "4", text: " Lovely " });
    await expect(addReview(shop.id, id, productId, { rating: 1 })).rejects.toThrow("already");
    expect((await productReviews(shop.id, productId)).count).toBe(0);
    const { rows: [review] } = await listReviews(shop.id, "PENDING");
    expect(review).toMatchObject({ name: "Meena", rating: 4, text: "Lovely" });
    expect(await countWaiting(shop.id)).toEqual({ reviews: 1, messages: 0 });
    await expect(setReviewStatus(`${slug}-b`, slug, review!.id, "PUBLISHED")).rejects.toThrow();
    await setReviewStatus(slug, slug, review!.id, "PUBLISHED");
    expect(await productReviews(shop.id, productId)).toMatchObject({ count: 1, average: 4 });
    expect((await listRatings(shop.id)).get(productId)).toEqual({ average: 4, count: 1 });
    expect((await listRatings(other.id)).size).toBe(0);
    await setReviewStatus(slug, slug, review!.id, "HIDDEN");
    expect((await productReviews(shop.id, productId)).count).toBe(0);
  });
});

describe("messages", () => {
  it("reach only that shop and can be marked answered", async () => {
    await expect(sendMessage(shop.id, { name: "M", phone: "1", message: "" })).rejects.toMatchObject({ fields: { phone: expect.any(String), message: expect.any(String) } });
    await sendMessage(shop.id, { name: "Meena", phone: "98765 11111", message: "Do you have this in green?" });
    expect((await listMessages(other.id, false)).rows).toEqual([]);
    const { rows: [message] } = await listMessages(shop.id, false);
    expect(message).toMatchObject({ phone: "9876511111" });
    await expect(setMessageDone(`${slug}-b`, slug, message!.id, true)).rejects.toThrow();
    await setMessageDone(slug, slug, message!.id, true);
    expect((await listMessages(shop.id, false)).rows).toEqual([]);
    expect((await listMessages(shop.id, true)).rows).toHaveLength(1);
  });

  it("can all be reached, even when some are answered between pages", async () => {
    await admin.contactMessage.createMany({ data: Array.from({ length: 32 }, (_, i) => ({ storeId: other.id, name: `N${i}`, phone: "9876511111", message: "Hello there", createdAt: new Date(2026, 0, 1, 0, i) })) });
    const first = await listMessages(other.id, false);
    expect([first.rows.length, first.rows[0]!.name]).toEqual([30, "N31"]);
    await setMessageDone(`${slug}-b`, `${slug}-b`, first.rows[29]!.id, true);
    const second = await listMessages(other.id, false, first.next!);
    expect([second.rows.map((m) => m.name), second.next]).toEqual([["N1", "N0"], null]);
    expect((await listMessages(other.id, false, "not an id!")).rows).toHaveLength(30);
  });
});

describe("delivery areas", () => {
  it("are read from the shop's settings and enforced at checkout", async () => {
    expect(deliversTo(parseShipping({}), "110001")).toBe(true);
    expect(deliveryDays(parseShipping({}))).toBe("");
    expect(deliveryDays(parseShipping({ minDays: 3, maxDays: 5 }))).toBe("3 to 5 working days");
    expect(deliveryDays(parseShipping({ maxDays: 1 }))).toBe("1 working day");
    await expect(setShipping(slug, slug, "0", "", { areas: "625, abc" })).rejects.toThrow("not a pincode");
    await expect(setShipping(slug, slug, "0", "", { minDays: "5", maxDays: "2" })).rejects.toThrow("less than");
    await expect(setShipping(slug, slug, "0", "", { minDays: "0" })).rejects.toThrow("1 to 60");
    await setShipping(slug, slug, "0", "", { minDays: "2", maxDays: "4", areas: "625 626001, 625" });
    const store = await admin.store.findUniqueOrThrow({ where: { slug } });
    expect(parseShipping(store.shipping)).toMatchObject({ minDays: 2, maxDays: 4, areas: ["625", "626001"] });
    await expect(order("110001")).rejects.toMatchObject({ fields: { pincode: expect.stringContaining("does not deliver") } });
    await order("625020");
    await order("626001");
    // A retry after a lost answer gets its order back, even if the area has been dropped since.
    const key = randomUUID();
    const placed = await order("626001", key);
    await setShipping(slug, slug, "0", "", { areas: "625" });
    expect((await order("626001", key)).id).toBe(placed.id);
    await expect(order("626001")).rejects.toThrow("does not deliver");
    await setShipping(slug, slug, "0", "");
    await order("110001");
  });
});
