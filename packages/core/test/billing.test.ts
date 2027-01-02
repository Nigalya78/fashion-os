import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createClient, disconnectDb } from "@fashionos/db";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { addMonths, addPlanMonths, countRefundsDue, expectedMonthly, feeFor, feeState, listPlanPayments, refundPlanPayment, remindAboutFees, setPaidUntil, settlePlanPayments, shopsCsv, startPlanPayment, upgradeOffer } from "../src/billing";
import { createStore } from "../src/stores";

interface Pay { id: string; amount: number; currency: string; status: string }
const orders = new Map<string, { amount: number; items: Pay[] }>();
const sentBack = new Map<string, number>();
let refundFails = false;
const mails: { to: string[]; subject: string; text: string }[] = [];
let count = 0;
let server: Server;
const admin = createClient(process.env.TEST_ADMIN_URL!);
const slug = `fee-${Date.now().toString(36)}`;
let storeId = "";
const DAY = 86_400_000;
const until = async () => (await admin.store.findUniqueOrThrow({ where: { id: storeId } })).paidUntil;
const set = (paidUntil: Date | null) => admin.store.update({ where: { id: storeId }, data: { paidUntil } });
const pay = (id: string, amount = orders.get(id)!.amount, status = "captured") => orders.get(id)!.items.push({ id: `pay_${slug}${++count}`, amount, currency: "INR", status });

beforeAll(async () => {
  server = createServer((request, response) => {
    let text = "";
    request.on("data", (part) => (text += part)).on("end", () => {
      const send = (body: unknown) => response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(body));
      if (request.url === "/emails") return mails.push(JSON.parse(text)), send({});
      const [, payment, refund] = /^\/v1\/payments\/([^/]+)(\/refund)?$/.exec(request.url!) ?? [];
      if (payment && refund && refundFails) return response.writeHead(500).end("{}");
      if (payment && refund) sentBack.set(payment, (sentBack.get(payment) ?? 0) + JSON.parse(text).amount);
      if (payment) return send({ amount_refunded: sentBack.get(payment) ?? 0 });
      const id = /orders\/([\w-]+)\/payments/.exec(request.url!)?.[1];
      if (id) return send({ items: orders.get(id)?.items ?? [] });
      const made = `order_${slug}${++count}`;
      orders.set(made, { amount: JSON.parse(text).amount, items: [] });
      send({ id: made });
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  for (const [name, value] of Object.entries({ RAZORPAY_API_URL: address, EMAIL_API_URL: `${address}/emails`, EMAIL_API_KEY: "k", EMAIL_FROM: "a@example.test", BILLING_RAZORPAY_KEY_ID: "rzp_test_x", BILLING_RAZORPAY_KEY_SECRET: "s" })) vi.stubEnv(name, value);
  await admin.user.createMany({ data: [{ id: slug, name: "o", email: `${slug}@example.test` }, { id: `${slug}-m`, name: "m", email: `${slug}-m@example.test` }, { id: `${slug}-a`, name: "a", email: `${slug}-a@example.test`, isPlatformAdmin: true }] });
  storeId = (await createStore(slug, { name: "Fee shop", slug })).id;
  await admin.membership.create({ data: { userId: `${slug}-m`, storeId, role: "MANAGER" } });
});
afterAll(async () => {
  vi.unstubAllEnvs();
  server.close();
  await admin.$disconnect();
  await disconnectDb();
});

describe("dates and amounts", () => {
  it("keeps the day, or takes the last one of a shorter month", () => {
    const from = (d: string) => new Date(`${d}T12:00:00+05:30`);
    expect(addMonths(from("2027-01-31"), 1)).toEqual(from("2027-02-28"));
    expect(addMonths(from("2027-11-15"), 3)).toEqual(from("2028-02-15"));
    // Half past midnight in India is still the day before in UTC.
    expect(addMonths(new Date("2027-03-31T00:30:00+05:30"), 1)).toEqual(new Date("2027-04-30T00:30:00+05:30"));
  });

  it("counts a locked price only for the months it was promised", () => {
    const now = new Date("2027-01-10T00:00:00Z");
    const shop = { plan: { pricePaise: 999_00 }, planOverrides: { lockedPricePaise: 499_00, lockedUntil: "2027-04-01T00:00:00Z" }, paidUntil: null };
    expect(feeFor(shop, 1, now)).toBe(499_00);
    // A year has two months free, in whole rupees.
    expect(feeFor(shop, 12, now)).toBe(8740_00);
    expect(feeFor({ plan: { pricePaise: 499_00 }, planOverrides: {}, paidUntil: null }, 12, now)).toBe(4990_00);
  });

  it("tells soon from late", () => {
    const now = Date.now();
    expect([null, new Date(now + 30 * DAY), new Date(now + 3 * DAY), new Date(now - 1)].map((d) => feeState(d, now))).toEqual(["new", "paid", "soon", "late"]);
  });
});

describe("paying", () => {
  it("is for the owner, and for the months on offer", async () => {
    await expect(startPlanPayment(`${slug}-m`, slug, "starter", 1)).rejects.toThrow("Only the owner");
    await expect(startPlanPayment(slug, slug, "starter", 5)).rejects.toThrow("Choose a pack");
    await expect(startPlanPayment(slug, slug, "pro", 1)).rejects.toThrow("Choose a pack");
    await expect(startPlanPayment(slug, slug, "growth", 0)).rejects.toThrow("Choose a pack");
  });

  it("counts a payment once, however often it is asked about", async () => {
    await set(null);
    const first = await startPlanPayment(slug, slug, "starter", 1);
    expect((await startPlanPayment(slug, slug, "starter", 1)).providerOrderId).toBe(first.providerOrderId);
    expect(await settlePlanPayments(storeId)).toBe(0);
    pay(first.providerOrderId, 100);
    expect(await settlePlanPayments(storeId)).toBe(0);
    expect(await until()).toBeNull();
    pay(first.providerOrderId);
    const all = await Promise.all([settlePlanPayments(storeId), settlePlanPayments(storeId), settlePlanPayments()]);
    expect(all.reduce((a, b) => a + b)).toBe(1);
    expect(Math.abs((await until())!.getTime() - addMonths(new Date(), 1).getTime())).toBeLessThan(60_000);
    // Paid early: no days are lost.
    const before = (await until())!;
    const next = await startPlanPayment(slug, slug, "starter", 12);
    expect(next.providerOrderId).not.toBe(first.providerOrderId);
    pay(next.providerOrderId);
    await settlePlanPayments(storeId);
    expect(await until()).toEqual(addMonths(before, 12));
    // Queued: the later one starts on the very day the one before it ends.
    const [later, earlier] = await listPlanPayments(storeId);
    expect(later!.fromDate).toEqual(earlier!.untilDate);
    expect(later!.untilDate).toEqual(addMonths(earlier!.untilDate!, 12));
  });

  it("lets a paused shop pay", async () => {
    await admin.store.update({ where: { id: storeId }, data: { status: "PAUSED" } });
    expect((await startPlanPayment(slug, slug, "starter", 1)).amountPaise).toBeGreaterThan(0);
    await admin.store.update({ where: { id: storeId }, data: { status: "ACTIVE" } });
  });
});

it("staff can add months, with a reason", async () => {
  await set(null);
  await expect(addPlanMonths(slug, storeId, { months: 1, amount: "", note: "x" })).rejects.toThrow("Only FashionOS staff");
  await expect(addPlanMonths(`${slug}-a`, storeId, { months: 1, amount: "", note: " " })).rejects.toThrow("Write how");
  await expect(addPlanMonths(`${slug}-a`, storeId, { months: 13, amount: "", note: "x" })).rejects.toThrow("1 to 12");
  await addPlanMonths(`${slug}-a`, storeId, { months: "2", amount: "998", note: "UPI" });
  expect((await listPlanPayments(storeId))[0]).toMatchObject({ months: 2, amountPaise: 99800, note: "UPI" });
  expect(await admin.auditLog.count({ where: { storeId, action: "store.fee" } })).toBe(1);
});

it("reminds a week before and on the day, not in between", async () => {
  const mine = async (paidUntil: Date | null) => {
    await set(paidUntil);
    mails.length = 0;
    await remindAboutFees();
    return mails.filter((m) => m.to[0] === `${slug}@example.test`).map((m) => m.subject);
  };
  expect(await mine(new Date(Date.now() + 6.5 * DAY))).toEqual([expect.stringContaining("is paid until")]);
  expect(await mine(new Date(Date.now() - 0.5 * DAY))).toEqual([expect.stringContaining("is due")]);
  for (const d of [null, new Date(Date.now() + 3 * DAY), new Date(Date.now() - 5 * DAY), new Date(Date.now() + 30 * DAY)]) expect(await mine(d)).toEqual([]);
});

it("opens a new shop with its first payment, and not before", async () => {
  const owner = `${slug}-n`;
  await admin.user.create({ data: { id: owner, name: "n", email: `${owner}@example.test` } });
  const shop = await createStore(owner, { name: "New", slug: owner }, { payFirst: true });
  const now = () => admin.store.findUniqueOrThrow({ where: { id: shop.id }, select: { status: true, opensOnPayment: true } });
  expect(await now()).toEqual({ status: "PAUSED", opensOnPayment: true });
  const { providerOrderId } = await startPlanPayment(owner, owner, "growth", 12);
  await settlePlanPayments(shop.id);
  expect((await now()).status).toBe("PAUSED");
  pay(providerOrderId);
  await settlePlanPayments(shop.id);
  expect(await now()).toEqual({ status: "ACTIVE", opensOnPayment: false });
  expect((await admin.store.findUniqueOrThrow({ where: { id: shop.id }, include: { plan: true } })).plan.code).toBe("growth");
  // Closed by staff for another reason: paying does not open it again.
  await admin.store.update({ where: { id: shop.id }, data: { status: "PAUSED" } });
  await addPlanMonths(`${slug}-a`, shop.id, { months: 1, amount: "", note: "x" });
  expect((await now()).status).toBe("PAUSED");
});

describe("moving up", () => {
  const plan = { pricePaise: 499_00 };
  const growth = { pricePaise: 999_00 };
  const now = new Date("2027-01-10T00:00:00Z");
  const left = (days: number) => upgradeOffer({ plan, planOverrides: {}, paidUntil: new Date(now.getTime() + days * DAY) }, growth, now);
  const inDays = (days: number) => new Date(now.getTime() + days * DAY);

  it("costs the difference in the last month, and starts a new one", () => {
    const month = addMonths(now, 1);
    for (const days of [0.001, 15, 31]) expect(left(days)).toEqual({ amountPaise: 500_00, until: month, newMonth: true });
    expect(left(-1)).toBeNull();
    // A locked price is what they really paid.
    expect(upgradeOffer({ plan, planOverrides: { lockedPricePaise: 399_00, lockedUntil: "2028-01-01T00:00:00Z" }, paidUntil: inDays(5) }, growth, now)?.amountPaise).toBe(600_00);
  });

  it("costs the difference for more time than that, and keeps the date", () => {
    expect(left(31.5)).toEqual({ amountPaise: 517_00, until: inDays(31.5), newMonth: false });
    expect(left(365)?.amountPaise).toBe(5000_00);
    expect(left(360)?.amountPaise).toBe(5000_00);
  });

  it("changes the pack at once, with a new month from that day", async () => {
    const code = async () => (await admin.store.findUniqueOrThrow({ where: { id: storeId }, include: { plan: true } })).plan.code;
    const end = new Date(Date.now() + 20 * DAY);
    await set(end);
    const older = await startPlanPayment(slug, slug, "starter", 1);
    const up = await startPlanPayment(slug, slug, "growth", 0);
    expect(up.amountPaise).toBe(500_00);
    pay(up.providerOrderId);
    await settlePlanPayments(storeId);
    expect(await code()).toBe("growth");
    const renewed = (await until())!;
    expect(Math.abs(renewed.getTime() - addMonths(new Date(), 1).getTime())).toBeLessThan(60_000);
    // Begun before moving up, paid after: more time, same pack.
    pay(older.providerOrderId);
    await settlePlanPayments(storeId);
    expect([await code(), await until()]).toEqual(["growth", addMonths(renewed, 1)]);
    // Smaller again only once the paid time is over.
    await expect(startPlanPayment(slug, slug, "starter", 1)).rejects.toThrow("Choose a pack");
    await set(new Date(Date.now() - DAY));
    pay((await startPlanPayment(slug, slug, "starter", 1)).providerOrderId);
    await settlePlanPayments(storeId);
    expect(await code()).toBe("starter");
    // More than a month left: the date stays.
    const far = new Date(Date.now() + 90 * DAY);
    await set(far);
    pay((await startPlanPayment(slug, slug, "growth", 0)).providerOrderId);
    await settlePlanPayments(storeId);
    expect([await code(), await until()]).toEqual(["growth", far]);
  });
});

it("sends a payment back once, and takes off the time it paid for", async () => {
  const staff = `${slug}-a`;
  const { plan: { code } } = await admin.store.findUniqueOrThrow({ where: { id: storeId }, include: { plan: true } });
  const begin = new Date(Date.now() + 10 * DAY);
  await set(begin);
  const buy = async () => {
    const { providerOrderId } = await startPlanPayment(slug, slug, code, 1);
    pay(providerOrderId);
    await settlePlanPayments(storeId);
    return admin.planPayment.findFirstOrThrow({ where: { providerOrderId } });
  };
  const older = await buy();
  const newer = await buy();
  await expect(refundPlanPayment(slug, newer.id, "x")).rejects.toThrow("Only FashionOS staff");
  await expect(refundPlanPayment(staff, newer.id, " ")).rejects.toThrow("Write why");
  await expect(refundPlanPayment(staff, older.id, "x")).rejects.toThrow("newest payment first");
  const due = await countRefundsDue();
  refundFails = true;
  await expect(refundPlanPayment(staff, newer.id, "Paid twice")).rejects.toThrow("could not be sent back just now");
  expect([await until(), await countRefundsDue()]).toEqual([newer.fromDate, due + 1]);
  refundFails = false;
  // Pressing it again finishes it.
  await refundPlanPayment(staff, newer.id, null);
  await expect(refundPlanPayment(staff, newer.id, "x")).rejects.toThrow("nothing to send back");
  expect([sentBack.get(newer.providerPaymentId!), await countRefundsDue()]).toEqual([newer.amountPaise, due]);
  // Razorpay still says it was paid. That must not give the time again.
  await settlePlanPayments(storeId);
  expect(await until()).toEqual(newer.fromDate);
  await refundPlanPayment(staff, older.id, "Closing the shop");
  expect(await until()).toEqual(begin);
});

it("corrects the paid date, with a reason", async () => {
  const staff = `${slug}-a`;
  const now = Date.parse("2027-01-10T00:00:00Z");
  await expect(setPaidUntil(slug, storeId, { day: "2027-02-01", reason: "x" }, now)).rejects.toThrow("Only FashionOS staff");
  await expect(setPaidUntil(staff, storeId, { day: "2027-02-01", reason: "" }, now)).rejects.toThrow("Write why");
  for (const day of ["", "soon", "2040-01-01", "2027-13-01"]) await expect(setPaidUntil(staff, storeId, { day, reason: "x" }, now)).rejects.toThrow("Choose a day");
  await setPaidUntil(staff, storeId, { day: "2027-02-01", reason: "Typing mistake" }, now);
  expect(await until()).toEqual(new Date("2027-02-01T23:59:59+05:30"));
});

it("adds up what open shops pay, locked prices too", async () => {
  const before = await expectedMonthly();
  const { plan } = await admin.store.findUniqueOrThrow({ where: { id: storeId }, include: { plan: true } });
  const lock = (lockedUntil: string) => admin.store.update({ where: { id: storeId }, data: { planOverrides: { lockedPricePaise: 100, lockedUntil } } });
  await lock(new Date(Date.now() + DAY).toISOString());
  expect(await expectedMonthly()).toBe(before - plan.pricePaise + 100);
  await lock(new Date(Date.now() - DAY).toISOString());
  expect(await expectedMonthly()).toBe(before);
  expect(await shopsCsv()).toContain(`Fee shop,${slug},,o,${slug}@example.test`);
});
