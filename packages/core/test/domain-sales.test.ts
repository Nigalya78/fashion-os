import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createClient, disconnectDb } from "@fashionos/db";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  dropExpiredDomains, forgetDomainPrices, getDomainOffer, getDomainPayment, getDomainSales, getRenewal, lastDomainOrder, markDomainBought, orderDomain, refundDomain, renewDomain, saveDomainSales,
  searchDomains, setUpDomain, settleDomainOrders,
} from "../src/domain-sales";
import { connectDomain, getDomain, removeDomain } from "../src/domains";
import { createStore } from "../src/stores";

const DAY = 86_400_000;
const run = Date.now().toString(36);
const [a, b, staff] = [`dsa-${run}`, `dsb-${run}`, `dss-${run}`];
const ids: Record<string, string> = {};
const admin = createClient(process.env.TEST_ADMIN_URL!);

// One server stands in for Hostinger, Vercel and Razorpay.
const world = {
  down: false, taken: new Set<string>(), premium: new Set<string>(), owned: new Map<string, string>(), zone: [] as { name: string; type: string; records: { content: string }[] }[],
  vercel: new Set<string>(), pointed: new Set<string>(), paid: new Map<string, number>(), refunded: new Map<string, number>(), refundFails: false, orders: 0,
};
let server: Server;
const year = (first: number, renew: number, currency = "INR") => [{ currency, price: 9_999_999, first_period_price: 1, period: 2, period_unit: "year" }, { currency, price: renew, first_period_price: first, period: 1, period_unit: "year" }];

beforeAll(async () => {
  server = createServer((request, response) => {
    let text = "";
    request.on("data", (part) => (text += part)).on("end", () => {
      const send = (status: number, body: unknown) => response.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(body));
      const url = new URL(request.url!, "http://x");
      const body = text ? JSON.parse(text) : {};
      const path = url.pathname;
      if (path.startsWith("/api/")) {
        if (world.down) return send(503, { message: "down" });
        if (request.headers.authorization !== "Bearer host") return send(401, { message: "Unauthenticated" });
        if (path.endsWith("/catalog")) {
          return send(200, { ".COM*": [{ name: ".COM.AU", prices: year(1, 1) }, { name: ".COM Domain", prices: year(80_000, 120_000) }], ".IN*": [{ name: ".IN", prices: year(50_050, 70_000) }], ".SHOP*": [{ name: ".SHOP", prices: year(100, 200, "USD") }] }[url.searchParams.get("name")!] ?? []);
        }
        if (path.endsWith("/availability")) {
          const rows = body.tlds.map((tld: string) => ({ domain: `${body.domain}.${tld}`, is_available: !world.taken.has(`${body.domain}.${tld}`), is_alternative: false, is_premium: world.premium.has(`${body.domain}.${tld}`) }));
          if (body.with_alternatives) rows.push({ domain: `my${body.domain}.${body.tlds[0]}`, is_available: true, is_alternative: true }, { domain: `best${body.domain}.xyz`, is_available: true, is_alternative: true });
          return send(200, rows);
        }
        if (path.endsWith("/portfolio")) return send(200, [{ domain: null, status: "active", expires_at: null }, ...[...world.owned].map(([domain, expires_at]) => ({ domain, status: "active", expires_at }))]);
        if (path.endsWith("/records")) return world.zone.push({ name: body.name, type: body.type, records: [{ content: body.content }] }), send(200, {});
        if (request.method === "DELETE") {
          world.zone = world.zone.filter((z) => !body.filters.some((f: { name: string; type: string }) => f.name === z.name && f.type === z.type));
          return send(200, {});
        }
        return send(200, world.zone);
      }
      if (path === "/v1/orders") return send(200, { id: `order_${run}${++world.orders}` });
      const order = /^\/v1\/orders\/([^/]+)\/payments$/.exec(path)?.[1];
      if (order) return send(200, { items: world.paid.has(order) ? [{ id: `pay_${order}`, amount: world.paid.get(order), currency: "INR", status: "captured" }] : [] });
      const [, payment, refund] = /^\/v1\/payments\/([^/]+)(\/refund)?$/.exec(path) ?? [];
      if (payment && refund) return world.refundFails ? send(500, {}) : (world.refunded.set(payment, (world.refunded.get(payment) ?? 0) + body.amount), send(200, {}));
      if (payment) return send(200, { amount_refunded: world.refunded.get(payment) ?? 0 });
      const show = (name: string) => ({ name, apexName: name.split(".").slice(-2).join("."), verified: true });
      const asked = /^\/v6\/domains\/([^/]+)\/config$/.exec(path)?.[1];
      if (asked) return send(200, { misconfigured: !world.pointed.has(asked), recommendedIPv4: [{ rank: 1, value: ["1.1.1.1"] }], recommendedCNAME: [{ rank: 1, value: "abc.vercel-dns.com." }] });
      const name = /^\/v(?:9|10)\/projects\/shops\/domains(?:\/([^/]+))?$/.exec(path)?.[1];
      if (!name) return world.vercel.add(body.name), send(200, show(body.name));
      if (!world.vercel.has(name)) return send(404, { error: { message: "none" } });
      if (request.method === "DELETE") return world.vercel.delete(name), send(200, {});
      send(200, show(name));
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const here = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  for (const [name, value] of Object.entries({
    HOSTINGER_API_URL: here, HOSTINGER_API_TOKEN: "host", RAZORPAY_API_URL: here, BILLING_RAZORPAY_KEY_ID: "rzp_test_x", BILLING_RAZORPAY_KEY_SECRET: "s",
    DOMAINS_API_URL: here, DOMAINS_VERCEL_TOKEN: "t", DOMAINS_VERCEL_PROJECT: "shops", DOMAINS_VERCEL_TEAM: "", ROOT_DOMAIN: "fashion.test", EMAIL_API_KEY: "",
  })) vi.stubEnv(name, value);
  vi.spyOn(console, "error").mockImplementation(() => {});
  for (const id of [a, b, staff]) await admin.user.create({ data: { id, name: "o", email: `${id}@example.test`, isPlatformAdmin: id === staff } });
  for (const slug of [a, b]) {
    ids[slug] = (await createStore(slug, { name: slug, slug })).id;
    await admin.store.update({ where: { id: ids[slug] }, data: { status: "ACTIVE", opensOnPayment: false } });
  }
  await admin.platformSettings.deleteMany();
});
beforeEach(() => void (world.down = false));
afterAll(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  server.close();
  await admin.platformSettings.deleteMany();
  await admin.$disconnect();
  await disconnectDb();
});

const owner = { name: "Anjali R", email: "Anjali@Example.test", phone: "98765 43210", address: "12 Car Street", city: "Madurai", state: "Tamil Nadu", pincode: "625001", agree: "on" };
const pay = async (id: string) => {
  const order = await admin.domainOrder.findUniqueOrThrow({ where: { id } });
  world.paid.set(order.providerOrderId, order.amountPaise);
  await settleDomainOrders(order.storeId);
};
const status = async (id: string) => (await admin.domainOrder.findUniqueOrThrow({ where: { id } })).status;

describe("searching", () => {
  it("adds tax and the fee, in whole rupees", async () => {
    const { offers, exactTaken, asked } = await searchDomains(" Anjali Silks ");
    expect([asked, exactTaken]).toEqual(["anjalisilks.com", false]);
    // 800 + 18% + 250 and 1200 + 18% + 250; 500.50 + 18% + 250 is 840.59, rounded up.
    expect(offers).toEqual([
      { hostname: "anjalisilks.com", firstPaise: 119_400, renewPaise: 166_600, costPaise: 94_400 },
      { hostname: "anjalisilks.in", firstPaise: 84_100, renewPaise: 107_600, costPaise: 59_059 },
    ]);
  });
  it("puts the ending that was asked for first, and offers similar names only with endings on sale", async () => {
    world.taken.add("silks.in");
    world.premium.add("silks.com");
    const { offers, exactTaken } = await searchDomains("https://www.silks.in/shop");
    expect([exactTaken, offers.map((o) => o.hostname)]).toEqual([true, ["mysilks.in"]]);
    await expect(getDomainOffer("silks.com")).rejects.toThrow("no longer free");
  });
  it("explains what it cannot search for", async () => {
    await expect(searchDomains("anjali.xyz")).rejects.toThrow("ending in .com or .in");
    for (const bad of ["", "a", "-x-", "a_b_c", "x".repeat(64), "ab--cd"]) await expect(searchDomains(bad), bad).rejects.toThrow("3 to 63");
    world.down = true;
    await expect(searchDomains("anjali")).rejects.toThrow("right now");
  });
  it("only staff set the fee and the endings, and an ending without a price in rupees is not sold", async () => {
    await expect(saveDomainSales(a, { fee: "1", endings: "com" })).rejects.toThrow("Only FashionOS staff");
    await expect(saveDomainSales(staff, { fee: "1", endings: "c0m" })).rejects.toThrow("not an ending");
    await saveDomainSales(staff, { fee: "300", endings: ".com shop" });
    expect(await getDomainSales()).toEqual({ feePaise: 30_000, endings: ["com", "shop"] });
    expect((await searchDomains("anjali")).offers).toMatchObject([{ hostname: "anjali.com", firstPaise: 124_400 }]);
    await saveDomainSales(staff, { fee: "250", endings: "com,in" });
  });
});

describe("buying", () => {
  const name = `${run}silks.in`;
  let id = "";
  it("checks the owner, the details and the price before any money", async () => {
    await expect(orderDomain(b, a, name, { ...owner, amount: "84100" })).rejects.toThrow("Only the owner");
    await expect(orderDomain(a, a, name, { ...owner, amount: "84100", email: "" })).rejects.toThrow("email");
    await expect(orderDomain(a, a, name, { ...owner, amount: "84100", agree: undefined })).rejects.toThrow("Tick the box");
    await expect(orderDomain(a, a, name, { ...owner, amount: "100" })).rejects.toThrow("price has changed");
    id = await orderDomain(a, a, name, { ...owner, amount: "84100" });
    expect(await getDomainPayment(ids[a]!, id)).toMatchObject({ amountPaise: 84_100, hostname: name, renewal: false });
    await expect(getDomainPayment(ids[b]!, id)).rejects.toThrow("no longer open");
  });
  it("counts only what Razorpay says was paid", async () => {
    expect([await settleDomainOrders(ids[a]), await status(id)]).toEqual([0, "CREATED"]);
    await expect(markDomainBought(staff, id)).rejects.toThrow("not waiting to be bought");
    await pay(id);
    expect([await status(id), await settleDomainOrders(ids[a])]).toEqual(["PAID", 0]);
    expect(await admin.domainOrder.findUnique({ where: { id } })).toMatchObject({ owner: { email: "anjali@example.test", phone: "9876543210" } });
  });
  it("keeps the name for the shop that paid", async () => {
    await expect(orderDomain(b, b, name, { ...owner, amount: "84100" })).rejects.toThrow("no longer free");
    await expect(orderDomain(a, a, `x${name}`, { ...owner, amount: "84100" })).rejects.toThrow("already buying");
    await expect(connectDomain(a, a, "other.in")).rejects.toThrow("We are buying");
  });
  it("is bought once Hostinger shows it, and then connects itself", async () => {
    await expect(markDomainBought(a, id)).rejects.toThrow("Only FashionOS staff");
    await expect(markDomainBought(staff, id)).rejects.toThrow("does not show");
    world.owned.set(name, new Date(Date.now() + 365 * DAY).toISOString());
    world.zone = [{ name: "@", type: "A", records: [{ content: "9.9.9.9" }] }, { name: "www", type: "CNAME", records: [{ content: "parked." }] }, { name: "@", type: "MX", records: [{ content: "mail." }] }];
    await markDomainBought(staff, id);
    const zone = () => world.zone.map((z) => `${z.name} ${z.type} ${z.records[0]!.content}`).sort();
    expect(zone()).toEqual(["@ A 1.1.1.1", "@ MX mail.", "www CNAME abc.vercel-dns.com"]);
    await setUpDomain(staff, id);
    expect(zone()).toHaveLength(3);
    expect(await getDomain(ids[a]!)).toMatchObject({ hostname: name, connected: false });
    world.pointed.add(name);
    const domain = await getDomain(ids[a]!);
    expect([domain!.connected, domain!.expiresAt!.getTime() > Date.now() + 364 * DAY]).toEqual([true, true]);
    await expect(removeDomain(a, a)).rejects.toThrow("bought this domain for you");
  });
});

describe("the next year", () => {
  const name = `${run}silks.in`;
  const expires = (days: number) => admin.domain.updateMany({ where: { hostname: name }, data: { expiresAt: new Date(Date.now() + days * DAY) } });
  it("can be paid in the last month, and counts once Hostinger shows it", async () => {
    expect(await getRenewal(ids[a]!)).toBeNull();
    await expect(renewDomain(a, a)).rejects.toThrow("cannot be renewed yet");
    await expires(20);
    expect(await getRenewal(ids[a]!)).toMatchObject({ amountPaise: 107_600 });
    const id = await renewDomain(a, a);
    await pay(id);
    await expect(renewDomain(a, a)).rejects.toThrow("paid for the next year already");
    world.owned.set(name, new Date(Date.now() + 20 * DAY).toISOString());
    await expect(markDomainBought(staff, id)).rejects.toThrow("another year");
    world.owned.set(name, new Date(Date.now() + 385 * DAY).toISOString());
    await markDomainBought(staff, id);
    expect((await getDomain(ids[a]!))!.expiresAt!.getTime()).toBeGreaterThan(Date.now() + 380 * DAY);
  });
  it("lets go of a name that ran out, but not one that was renewed or that we cannot ask about", async () => {
    await expires(-1);
    world.down = true;
    expect(await dropExpiredDomains()).toBe(0);
    world.down = false;
    expect(await dropExpiredDomains()).toBe(0);
    expect((await getDomain(ids[a]!))!.expiresAt!.getTime()).toBeGreaterThan(Date.now());
    await expires(-1);
    world.owned.delete(name);
    expect(await dropExpiredDomains()).toBe(1);
    expect(await getDomain(ids[a]!)).toBeNull();
    expect((await admin.store.findUniqueOrThrow({ where: { id: ids[a] } })).domain).toBe("");
  });
});

it("sends everything back once when a name cannot be bought", async () => {
  const id = await orderDomain(b, b, `${run}gone.com`, { ...owner, amount: "119400" });
  await pay(id);
  const payment = (await admin.domainOrder.findUniqueOrThrow({ where: { id } })).providerPaymentId!;
  await expect(refundDomain(b, id, "x")).rejects.toThrow("Only FashionOS staff");
  await expect(refundDomain(staff, id, " ")).rejects.toThrow("Write why");
  world.refundFails = true;
  await expect(refundDomain(staff, id, "Somebody else was faster.")).rejects.toThrow("could not be sent back just now");
  expect(await status(id)).toBe("FAILED");
  await expect(markDomainBought(staff, id)).rejects.toThrow("not waiting");
  world.refundFails = false;
  await refundDomain(staff, id, "");
  expect([await status(id), world.refunded.get(payment)]).toEqual(["REFUNDED", 119_400]);
  await expect(refundDomain(staff, id, "again")).rejects.toThrow("nothing to send back");
  expect(world.refunded.get(payment)).toBe(119_400);
  expect(await lastDomainOrder(ids[b]!)).toMatchObject({ status: "REFUNDED", reason: "Somebody else was faster." });
  forgetDomainPrices();
});
