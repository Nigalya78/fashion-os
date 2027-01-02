import { createHmac, randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createClient, disconnectDb } from "@fashionos/db";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createProduct, getProduct, requireShop, type Shop } from "../src/catalogue";
import { paymentChoices, paymentWords } from "../src/checkout-rules";
import { connectRazorpay, disconnectRazorpay, expireAllUnpaid, expireUnpaid, getFreshOrder, getWebhookSecret, openSecrets, PAY_MINUTES, readRazorpayWebhook, refundOrder, sealSecrets, settleOnlineOrder, startOnlinePayment } from "../src/online-payment";
import { cancelOwnOrder, getOrder, placeOrder, setShipping, updateOrderStatus } from "../src/orders";
import { createStore } from "../src/stores";

// A stand-in for api.razorpay.com that remembers orders, payments and refunds.
interface Pay { id: string; amount: number; currency: string; status: string }
const remote = { orders: new Map<string, Pay[]>(), refunds: new Map<string, { id: string; amount: number; status: string }>(), refundStatus: "processed", down: false, count: 0 };
const KEYS = { keyId: "rzp_test_abcDEF123456", keySecret: "secretSECRET123456" };
let server: Server;

const path_ = (url: string) => url.endsWith("/orders?count=1");
const admin = createClient(process.env.TEST_ADMIN_URL!);
const slug = `rzp-${Date.now().toString(36)}`;
let shop: Shop;
let item: { productId: string; variantId: string };
let phone = 9200000000;

const buy = (payment = "RAZORPAY") => placeOrder({
  storeId: shop.id, lines: [{ variantId: item.variantId, quantity: 1 }], checkoutKey: randomUUID(), expectedTotalPaise: 50000, payment,
  address: { name: "Asha", phone: String(phone++), address: "12 Main Road", city: "Madurai", state: "Tamil Nadu", pincode: "625001" },
});
const stock = async () => (await getProduct(shop.id, item.productId))!.variants[0]!.stock;
/** An order with its payment window open, and a way to pay it. */
async function open() {
  const order = await buy();
  const { providerOrderId } = await startOnlinePayment(shop.id, order.id);
  const pay = (status = "captured", amount = 50000) => remote.orders.get(providerOrderId)!.push({ id: `pay_${++remote.count}`, amount, currency: "INR", status });
  return { id: order.id, providerOrderId, pay };
}
const age = (id: string, minutes: number) => admin.order.update({ where: { id }, data: { createdAt: new Date(Date.now() - minutes * 60_000) } });

beforeAll(async () => {
  process.env.BETTER_AUTH_SECRET ??= "test-secret-test-secret-test-secret";
  server = createServer((request, response) => {
    let text = "";
    request.on("data", (part) => (text += part)).on("end", () => {
      const send = (status: number, body: unknown) => response.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(body));
      const no = (status: number, description: string) => send(status, { error: { description } });
      if (remote.down) return no(502, "down");
      if (request.headers.authorization === `Basic ${Buffer.from("rzp_test_otherACCOUNT12:otherSECRET123456").toString("base64")}`) return path_(request.url!) ? send(200, { items: [] }) : no(400, "The id provided does not exist");
      if (request.headers.authorization !== `Basic ${Buffer.from(`${KEYS.keyId}:${KEYS.keySecret}`).toString("base64")}`) return no(401, "Authentication failed");
      const body = text ? JSON.parse(text) : {};
      const path = request.url!.replace("/v1", "");
      if (path === "/orders?count=1") return send(200, { items: [] });
      if (path === "/orders") {
        const id = `order_${slug.replace("-", "")}${++remote.count}`;
        remote.orders.set(id, []);
        return send(200, { id, amount: body.amount });
      }
      const payments = /^\/orders\/(\w+)\/payments$/.exec(path);
      if (payments) return remote.orders.has(payments[1]!) ? send(200, { items: remote.orders.get(payments[1]!) }) : no(400, "The id provided does not exist");
      const known = /^\/orders\/(\w+)$/.exec(path);
      if (known) return remote.orders.has(known[1]!) ? send(200, { id: known[1] }) : no(400, "The id provided does not exist");
      const asked = /^\/payments\/\w+\/refunds\/(\w+)$/.exec(path);
      if (asked) return send(200, [...remote.refunds.values()].find((r) => r.id === asked[1]));
      const [, id, what] = /^\/payments\/(\w+)\/(capture|refund)$/.exec(path) ?? [];
      const payment = [...remote.orders.values()].flat().find((p) => p.id === id);
      if (!payment) return no(400, "The id provided does not exist");
      if (what === "capture") return send(200, Object.assign(payment, { status: "captured" }));
      const key = String(request.headers["x-refund-idempotency"]);
      if (body.amount > payment.amount) return no(400, "The refund amount is too large");
      if (!remote.refunds.has(key)) remote.refunds.set(key, { id: `rfnd_${++remote.count}`, amount: body.amount, status: remote.refundStatus });
      return send(200, remote.refunds.get(key));
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  process.env.RAZORPAY_API_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  for (const id of [slug, `${slug}-manager`, `${slug}-staff`]) await admin.user.create({ data: { id, name: "o", email: `${id}@example.test` } });
  await createStore(slug, { name: "Online", slug });
  shop = await requireShop(slug, slug);
  await admin.membership.createMany({ data: [{ userId: `${slug}-manager`, storeId: shop.id, role: "MANAGER" }, { userId: `${slug}-staff`, storeId: shop.id, role: "STAFF" }] });
  const product = await createProduct(shop, { title: "Saree", status: "ACTIVE" }, { sku: "R1", price: "500", stock: 50 });
  item = { productId: product.id, variantId: (await getProduct(shop.id, product.id))!.variants[0]!.id };
});
beforeEach(() => { remote.down = false; remote.refundStatus = "processed"; });

afterAll(async () => {
  delete process.env.RAZORPAY_API_URL;
  server.close();
  await admin.$disconnect();
  await disconnectDb();
});

describe("the shop's keys", () => {
  it("are kept so that only this shop's row opens them", () => {
    const sealed = sealSecrets("shop-a", { keySecret: "k", webhookSecret: "w" });
    expect(sealed).not.toContain("k\"");
    expect(openSecrets("shop-a", sealed)).toEqual({ keySecret: "k", webhookSecret: "w" });
    expect(() => openSecrets("shop-b", sealed)).toThrow();
  });

  it("are taken from the owner only, and only when Razorpay accepts them", async () => {
    await expect(buy()).rejects.toThrow("Choose again");
    await expect(connectRazorpay(`${slug}-manager`, slug, KEYS)).rejects.toThrow("Only the owner");
    await expect(connectRazorpay(slug, slug, { ...KEYS, keyId: "abc" })).rejects.toThrow("not a Razorpay Key ID");
    await expect(connectRazorpay(slug, slug, { ...KEYS, keySecret: "wrongwrongwrong" })).rejects.toThrow("does not accept");
    remote.down = true;
    await expect(connectRazorpay(slug, slug, KEYS)).rejects.toThrow("Could not reach");
    remote.down = false;
    await connectRazorpay(slug, slug, KEYS);
    const row = await admin.paymentAccount.findUniqueOrThrow({ where: { storeId: shop.id } });
    expect(JSON.stringify(row)).not.toContain(KEYS.keySecret);
    await expect(getWebhookSecret(`${slug}-manager`, slug)).rejects.toThrow("Only the owner");
  });

  it("stay when the other choices are saved, and keep the webhook secret when changed", async () => {
    const secret = await getWebhookSecret(slug, slug);
    await connectRazorpay(slug, slug, KEYS);
    expect(await getWebhookSecret(slug, slug)).toBe(secret);
    await setShipping(slug, slug, { cod: false });
    const { payment } = await admin.store.findUniqueOrThrow({ where: { id: shop.id } });
    expect(paymentChoices(payment)).toEqual(["RAZORPAY"]);
    expect(paymentWords(payment).title).toBe("Pay online");
    await setShipping(slug, slug, { cod: true });
  });
});

describe("paying online", () => {
  it("confirms the order only once Razorpay has the whole amount", async () => {
    const before = await stock();
    const { id, pay, providerOrderId } = await open();
    expect(await stock()).toBe(before - 1);
    expect((await startOnlinePayment(shop.id, id)).providerOrderId).toBe(providerOrderId);
    expect(await settleOnlineOrder(shop.id, id)).toBe("unpaid");
    pay("failed");
    pay("captured", 100);
    expect(await settleOnlineOrder(shop.id, id)).toBe("unpaid");
    pay("created");
    expect(await settleOnlineOrder(shop.id, id)).toBe("trying");
    // The seller cannot say so.
    await expect(updateOrderStatus(slug, slug, id, "CONFIRMED")).rejects.toThrow("already changed");
    pay();
    expect(await getFreshOrder(shop.id, id)).toMatchObject({ status: "CONFIRMED", paidAt: expect.any(Date) });
    await expect(startOnlinePayment(shop.id, id)).rejects.toThrow("not waiting");
    await updateOrderStatus(slug, slug, id, "PACKED");
    expect(await settleOnlineOrder(shop.id, id)).toBe("paid");
    expect((await getOrder(shop.id, id))!.status).toBe("PACKED");
  });

  it("makes one Razorpay order when two tabs open at once", async () => {
    const order = await buy();
    const both = await Promise.all([startOnlinePayment(shop.id, order.id), startOnlinePayment(shop.id, order.id)]);
    expect(both[0].providerOrderId).toBe(both[1].providerOrderId);
    await cancelOwnOrder(shop.id, order.id);
  });

  it("takes a payment that the shop's Razorpay settings only hold", async () => {
    const { id, pay } = await open();
    pay("authorized");
    expect(await settleOnlineOrder(shop.id, id)).toBe("paid");
  });

  it("does not cancel what has just been paid", async () => {
    const { id, pay } = await open();
    remote.down = true;
    await expect(cancelOwnOrder(shop.id, id)).rejects.toThrow("could not check");
    remote.down = false;
    pay();
    await expect(cancelOwnOrder(shop.id, id)).rejects.toThrow("paid now");
    const other = await open();
    other.pay();
    await expect(updateOrderStatus(slug, slug, other.id, "CANCELLED")).rejects.toThrow("just paid");
    expect((await getOrder(shop.id, other.id))!.status).toBe("CONFIRMED");
  });
});

describe("not paying", () => {
  it("puts the items back after the time is over, and never touches a paid order", async () => {
    const before = await stock();
    const [never, slow, paid, fresh] = [await buy(), await open(), await open(), await open()];
    slow.pay("created");
    paid.pay();
    for (const { id } of [never, slow, paid]) await age(id, PAY_MINUTES + 1);
    await expect(startOnlinePayment(shop.id, never.id)).rejects.toThrow("time to pay");
    remote.down = true;
    expect(await expireUnpaid(shop.id)).toBe(1); // only the one Razorpay never heard of
    remote.down = false;
    expect(await expireUnpaid(shop.id)).toBe(0);
    const states = await Promise.all([never, slow, paid, fresh].map(async ({ id }) => (await getOrder(shop.id, id))!.status));
    expect(states).toEqual(["CANCELLED", "PENDING_PAYMENT", "CONFIRMED", "PENDING_PAYMENT"]);
    await age(slow.id, PAY_MINUTES + 61);
    expect(await expireAllUnpaid()).toBe(1);
    await cancelOwnOrder(shop.id, fresh.id);
    expect(await stock()).toBe(before - 1);
  });
});

describe("the webhook", () => {
  const sign = (body: string, secret: string) => createHmac("sha256", secret).update(body).digest("hex");

  it("is believed only with the right signature, and changes nothing the second time", async () => {
    const { id, pay, providerOrderId } = await open();
    const secret = (await getWebhookSecret(slug, slug))!;
    const body = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { order_id: providerOrderId } } } });
    expect(await readRazorpayWebhook(shop.id, body, sign(body, "guess"))).toBe(false);
    expect(await readRazorpayWebhook(shop.id, body, "")).toBe(false);
    // Signed, but Razorpay itself knows of no payment.
    expect(await readRazorpayWebhook(shop.id, body, sign(body, secret))).toBe(true);
    expect((await getOrder(shop.id, id))!.status).toBe("PENDING_PAYMENT");
    pay();
    for (let i = 0; i < 2; i++) expect(await readRazorpayWebhook(shop.id, body, sign(body, secret))).toBe(true);
    expect((await getOrder(shop.id, id))!.status).toBe("CONFIRMED");
    for (const odd of ["not json", "{}", "null", '{"payload":{"payment":{"entity":{"order_id":"order_unknown"}}}}']) expect(await readRazorpayWebhook(shop.id, odd, sign(odd, secret))).toBe(true);
  });
});

describe("sending money back", () => {
  it("works once, for a cancelled paid order, by the owner or a manager", async () => {
    const { id, pay } = await open();
    pay();
    await settleOnlineOrder(shop.id, id);
    await expect(refundOrder(slug, slug, id, 50000)).rejects.toThrow("no online payment");
    await updateOrderStatus(slug, slug, id, "CANCELLED");
    await expect(refundOrder(`${slug}-staff`, slug, id, 50000)).rejects.toThrow("Only the owner or a manager");
    for (const wrong of [0, 50001, 10.5, Number.NaN]) await expect(refundOrder(slug, slug, id, wrong)).rejects.toThrow("Enter an amount");
    remote.down = true;
    await expect(refundOrder(slug, slug, id, 42000)).rejects.toThrow("did not answer");
    remote.down = false;
    await expect(refundOrder(slug, slug, id, 50000)).rejects.toThrow("same amount");
    await refundOrder(`${slug}-manager`, slug, id, 42000);
    expect(await getOrder(shop.id, id)).toMatchObject({ refundPaise: 42000, refundRef: expect.stringMatching(/^rfnd_/), refundStatus: "processed" });
    await expect(refundOrder(slug, slug, id, 42000)).rejects.toThrow("already sent back");
  });

  it("shows money that arrived after the order was cancelled", async () => {
    const { id, pay } = await open();
    await cancelOwnOrder(shop.id, id);
    const before = await stock();
    pay("authorized");
    expect((await getFreshOrder(shop.id, id))!.paidAt).toBeNull(); // not taken: Razorpay returns it
    pay();
    expect(await getFreshOrder(shop.id, id)).toMatchObject({ status: "CANCELLED", paidAt: expect.any(Date) });
    expect(await stock()).toBe(before);
    await refundOrder(slug, slug, id, 50000);
  });
});

describe("a refund that is not finished", () => {
  async function cancelled() {
    const order = await open();
    order.pay();
    await settleOnlineOrder(shop.id, order.id);
    await updateOrderStatus(slug, slug, order.id, "CANCELLED");
    return order.id;
  }
  const last = () => [...remote.refunds.values()].at(-1)!;

  it("is asked about until Razorpay says how it ended, and can be sent again only if it failed", async () => {
    const id = await cancelled();
    remote.refundStatus = "pending";
    await refundOrder(slug, slug, id, 50000);
    expect(await getFreshOrder(shop.id, id)).toMatchObject({ refundStatus: "pending", refundPaise: 50000 });
    await expect(refundOrder(slug, slug, id, 50000)).rejects.toThrow("already sent back");
    last().status = "failed";
    expect(await getFreshOrder(shop.id, id)).toMatchObject({ refundStatus: "failed", refundPaise: 0 });
    const before = remote.refunds.size;
    remote.refundStatus = "processed";
    await refundOrder(slug, slug, id, 45000); // a new refund, not the failed one again
    expect(remote.refunds.size).toBe(before + 1);
    expect(await getFreshOrder(shop.id, id)).toMatchObject({ refundStatus: "processed", refundPaise: 45000, refundRef: last().id });
  });

  it("keeps the amount when an earlier try had no answer, even after a clear no", async () => {
    const id = await cancelled();
    remote.down = true;
    await expect(refundOrder(slug, slug, id, 20000)).rejects.toThrow("did not answer");
    remote.down = false;
    const payment = await admin.payment.findFirstOrThrow({ where: { orderId: id } });
    await admin.payment.update({ where: { id: payment.id }, data: { providerPaymentId: `gone_${id}` } });
    await expect(refundOrder(slug, slug, id, 20000)).rejects.toThrow("may have gone through");
    expect((await getOrder(shop.id, id))!.refundPaise).toBe(20000);
    await admin.payment.update({ where: { id: payment.id }, data: { providerPaymentId: payment.providerPaymentId } });
    await refundOrder(slug, slug, id, 20000);
  });
});

describe("closing what nobody paid", () => {
  const late = async (count: number) => {
    const ids = [];
    for (let i = 0; i < count; i++) ids.push((await buy()).id);
    await admin.order.updateMany({ where: { id: { in: ids } }, data: { createdAt: new Date(Date.now() - 2 * 3_600_000) } });
    return ids;
  };

  it("gets past orders that cannot be checked", async () => {
    const stuck = await late(21);
    await admin.payment.createMany({ data: stuck.map((orderId, i) => ({ storeId: shop.id, orderId, amountPaise: 50000, providerOrderId: `order_gone_${slug}_${i}` })) });
    const [free] = await late(1);
    await admin.order.update({ where: { id: free }, data: { createdAt: new Date(Date.now() - 3_600_000) } });
    expect(await expireUnpaid(shop.id)).toBe(1);
    expect((await getOrder(shop.id, free!))!.status).toBe("CANCELLED");
    for (const id of stuck) await cancelOwnOrder(shop.id, id).catch(() => admin.order.update({ where: { id }, data: { status: "CANCELLED" } }));
  });

  it("goes on with the other shops when one shop's keys cannot be opened", async () => {
    await createStore(`${slug}-staff`, { name: "Broken", slug: `${slug}-broken` });
    const broken = await admin.store.update({ where: { slug: `${slug}-broken` }, data: { payment: { razorpay: "rzp_test_abcdefgh1234" }, paymentAccount: { create: { publicKeyId: "rzp_test_abcdefgh1234", encryptedSecret: "bm90IGEgc2VjcmV0IGF0IGFsbCwgbm90IG9uZSBiaXQgb2YgaXQ=" } } } });
    const customer = await admin.customer.create({ data: { storeId: broken.id, name: "a", phone: "9300000000" } });
    await admin.order.create({ data: { storeId: broken.id, number: 1, customerId: customer.id, checkoutKey: randomUUID(), status: "PENDING_PAYMENT", paymentMethod: "RAZORPAY", subtotalPaise: 100, totalPaise: 100, shippingAddress: {}, createdAt: new Date(0) } });
    const [mine] = await late(1);
    await expireAllUnpaid();
    expect((await getOrder(shop.id, mine!))!.status).toBe("CANCELLED");
  });

  it("finds a payment however late somebody looks, then stops asking", async () => {
    const [found, never] = [await open(), await open()];
    for (const { id } of [found, never]) {
      await cancelOwnOrder(shop.id, id);
      await age(id, 5 * 24 * 60);
    }
    found.pay();
    expect((await getFreshOrder(shop.id, found.id))!.paidAt).toBeInstanceOf(Date);
    expect((await getFreshOrder(shop.id, never.id))!.paidAt).toBeNull();
    never.pay(); // cannot really happen: shows that nobody asks again
    expect((await getFreshOrder(shop.id, never.id))!.paidAt).toBeNull();
  });
});

describe("another Razorpay account", () => {
  const other = { keyId: "rzp_test_otherACCOUNT12", keySecret: "otherSECRET123456" };
  it("cannot be put in while somebody is paying into the old one", async () => {
    const { id } = await open();
    await expect(connectRazorpay(slug, slug, other)).rejects.toThrow("another Razorpay account");
    await connectRazorpay(slug, slug, KEYS);
    await cancelOwnOrder(shop.id, id);
    await connectRazorpay(slug, slug, other);
    await connectRazorpay(slug, slug, KEYS);
  });
});

describe("disconnecting", () => {
  it("waits for people who are paying, then deletes the keys", async () => {
    const { id } = await open();
    await expect(disconnectRazorpay(slug, slug)).rejects.toThrow("paying right now");
    await cancelOwnOrder(shop.id, id);
    await disconnectRazorpay(slug, slug);
    expect(await admin.paymentAccount.count({ where: { storeId: shop.id } })).toBe(0);
    await expect(buy()).rejects.toThrow("Choose again");
  });
});
