import { createClient, disconnectDb, getDb } from "@fashionos/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { incomeByMonth, planPaymentsCsv } from "../src/billing";
import { setPlatformAdmin, signOutPerson, turnOffTwoStep } from "../src/people";
import { addShopNote, savePlan, setShopIdentity } from "../src/platform";
import { createStore } from "../src/stores";
import { answerHelp, askForHelp, countOpenHelp, getPlatformSettings, listShopHelp, saveNotice, saveSupportContact } from "../src/support";

const admin = createClient(process.env.TEST_ADMIN_URL!);
const run = `pa${Date.now().toString(36)}`;
const [staff, seller, other] = [`${run}-staff`, `${run}-seller`, `${run}-other`];
let shop: string, rival: string, plan: { id: string; name: string; pricePaise: number; limits: unknown };

beforeAll(async () => {
  await admin.user.createMany({ data: [
    { id: staff, name: "Staff", email: `${staff}@example.test`, isPlatformAdmin: true, twoFactorEnabled: true },
    { id: seller, name: "Seller", email: `${seller}@example.test`, twoFactorEnabled: true },
    { id: other, name: "Other", email: `${other}@example.test` },
  ] });
  shop = (await createStore(seller, { name: "Test Silks", slug: `${run}-a` })).id;
  rival = (await createStore(other, { name: "Rival", slug: `${run}-b` })).id;
  plan = await admin.plan.create({ data: { code: run, name: "Test plan", pricePaise: 10000, limits: { products: 5, themes: -1, whatsapp: true } } });
});
afterAll(async () => {
  await admin.plan.deleteMany({ where: { code: run } });
  await admin.platformSettings.deleteMany();
  await admin.$disconnect();
  await disconnectDb();
});

describe("platform admin", () => {
  it("changes a plan, and the app cannot do so by itself", async () => {
    const input = { name: "Bigger", price: "1,299", products: "", categories: "10", variantsPerProduct: "20", staffLogins: "3", photoMb: "2048", fullReports: "on" };
    await expect(savePlan(seller, plan.id, input)).rejects.toThrow("Only FashionOS staff");
    await expect(savePlan(staff, plan.id, { ...input, price: "abc" })).rejects.toThrow();
    await expect(savePlan(staff, plan.id, { ...input, staffLogins: "-2" })).rejects.toThrow("Staff logins");
    await savePlan(staff, plan.id, input);
    const saved = await admin.plan.findUniqueOrThrow({ where: { id: plan.id } });
    expect(saved).toMatchObject({ name: "Bigger", pricePaise: 129900, isPublic: false });
    // What the form does not show is kept.
    expect(saved.limits).toMatchObject({ products: -1, categories: 10, photoMb: 2048, fullReports: true, themes: -1, whatsapp: true });
    await expect(getDb().plan.update({ where: { id: plan.id }, data: { pricePaise: 1 } })).rejects.toThrow();
    await expect(getDb().$executeRaw`SELECT admin_save_plan(${seller}, ${plan.id}, 'x', 1, '{}'::jsonb, true)`).rejects.toThrow("only a platform admin");
  });

  it("gives and takes admin access, never for oneself", async () => {
    await expect(setPlatformAdmin(seller, other, true)).rejects.toThrow("Only FashionOS staff");
    await expect(getDb().$executeRaw`SELECT admin_set_admin(${seller}, ${seller}, true)`).rejects.toThrow("only a platform admin");
    await expect(setPlatformAdmin(staff, staff, false)).rejects.toThrow("Another admin");
    await setPlatformAdmin(staff, other, true);
    // A new admin without two-step login cannot make more admins.
    await expect(setPlatformAdmin(other, seller, true)).rejects.toThrow();
    await expect(turnOffTwoStep(staff, other)).rejects.toThrow("always needs");
    await setPlatformAdmin(staff, other, false);
    expect((await admin.user.findUniqueOrThrow({ where: { id: other } })).isPlatformAdmin).toBe(false);
  });

  it("helps a seller who lost their phone", async () => {
    const session = (n: number) => ({ id: `${run}-s${n}`, token: `${run}-t${n}`, userId: seller, expiresAt: new Date(Date.now() + 60_000) });
    await admin.session.create({ data: session(1) });
    await admin.twoFactor.create({ data: { id: run, userId: seller, secret: run, backupCodes: "x" } });
    await turnOffTwoStep(staff, seller);
    expect(await admin.user.findUniqueOrThrow({ where: { id: seller }, include: { sessions: true, twoFactors: true } })).toMatchObject({ twoFactorEnabled: false, sessions: [], twoFactors: [] });
    await admin.session.create({ data: session(2) });
    await signOutPerson(staff, seller);
    expect(await admin.session.count({ where: { userId: seller } })).toBe(0);
  });

  it("changes a shop's name and address, and keeps notes", async () => {
    await expect(setShopIdentity(staff, shop, { name: "Test Silks", slug: `${run}-b` })).rejects.toThrow("Another shop has that address");
    await expect(setShopIdentity(staff, shop, { name: "Test Silks", slug: "admin" })).rejects.toThrow("reserved");
    await setShopIdentity(staff, shop, { name: "Nila Silks", slug: `${run}-c` });
    expect(await admin.store.findUniqueOrThrow({ where: { id: shop } })).toMatchObject({ name: "Nila Silks", slug: `${run}-c` });
    await expect(addShopNote(seller, shop, "hi")).rejects.toThrow("Only FashionOS staff");
    await addShopNote(staff, shop, "Will pay on Friday");
    expect(await admin.auditLog.count({ where: { storeId: shop, action: "store.note" } })).toBe(1);
  });

  it("answers sellers' questions", async () => {
    await expect(askForHelp(other, `${run}-c`, "Not my shop")).rejects.toThrow("cannot change this shop");
    const before = await countOpenHelp();
    for (let i = 0; i < 5; i++) await askForHelp(seller, `${run}-c`, `Question ${i}`);
    await expect(askForHelp(seller, `${run}-c`, "One more")).rejects.toThrow("earlier questions");
    expect(await countOpenHelp()).toBe(before + 5);
    const [asked] = await listShopHelp(shop);
    await expect(answerHelp(seller, asked!.id, "mine")).rejects.toThrow("Only FashionOS staff");
    expect(await answerHelp(staff, asked!.id, " Here is how ")).toMatchObject({ to: `${seller}@example.test`, slug: `${run}-c`, answer: "Here is how" });
    expect((await listShopHelp(shop))[0]).toMatchObject({ answer: "Here is how" });
    expect(await listShopHelp(rival)).toEqual([]);
  });

  it("keeps the support contact and the notice apart", async () => {
    await saveNotice(staff, { notice: "Closed for Pongal" });
    await expect(saveSupportContact(staff, { supportPhone: "123" })).rejects.toThrow("10-digit");
    await saveSupportContact(staff, { supportPhone: "+91 98765 43210", supportEmail: "Help@Example.test" });
    expect(await getPlatformSettings()).toEqual({ supportPhone: "9876543210", supportEmail: "help@example.test", notice: "Closed for Pongal" });
    await expect(saveNotice(seller, { notice: "x" })).rejects.toThrow("Only FashionOS staff");
  });

  it("adds up what came in, by month in India", async () => {
    const now = new Date("2031-03-15T00:00:00Z");
    const pay = (paidAt: string, amountPaise: number, note = "") => ({ storeId: shop, months: 1, amountPaise, status: "PAID" as const, paidAt: new Date(paidAt), note });
    // 28 February 19:00 UTC is already 1 March in India.
    await admin.planPayment.createMany({ data: [pay("2031-02-28T19:00:00Z", 49900, "=cmd()"), pay("2031-02-10T00:00:00Z", 99900), pay("2031-03-02T00:00:00Z", 0)] });
    expect(await incomeByMonth(3, now)).toEqual([{ key: "2031-01", count: 0, paise: 0 }, { key: "2031-02", count: 1, paise: 99900 }, { key: "2031-03", count: 1, paise: 49900 }]);
    const csv = await planPaymentsCsv();
    expect(csv).toContain("Nila Silks");
    expect(csv).toContain("'=cmd()");
  });
});
