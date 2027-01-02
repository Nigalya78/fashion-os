import { createClient, disconnectDb, getDb } from "@fashionos/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { incomeByMonth, planPaymentsCsv } from "../src/billing";
import { correctPerson, setPlatformAdmin, signOutPerson, turnOffTwoStep } from "../src/people";
import { createProduct, duplicateProduct, updateProduct } from "../src/catalogue";
import { addShopNote, createPlan, giveShopTo, holdProduct, savePlan, setShopIdentity } from "../src/platform";
import { createStore, findMembership } from "../src/stores";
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
  await admin.plan.deleteMany({ where: { OR: [{ code: run }, { name: { startsWith: run } }] } });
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

  it("makes a new plan", async () => {
    const input = { name: `${run} 2!`, price: "1999", products: "", categories: "", variantsPerProduct: "", staffLogins: "9", photoMb: "" };
    await expect(createPlan(seller, input)).rejects.toThrow("Only FashionOS staff");
    await expect(createPlan(staff, { ...input, price: "0" })).rejects.toThrow("price");
    await createPlan(staff, input);
    await expect(createPlan(staff, { ...input, name: input.name.toUpperCase() })).rejects.toThrow("Another plan has that name");
    const made = await admin.plan.findFirstOrThrow({ where: { name: input.name } });
    expect(made).toMatchObject({ pricePaise: 199900, isPublic: false, limits: { products: -1, staffLogins: 9, fullReports: false } });
    // The payment page reads the code from its address as letters.
    expect(made.code).toMatch(/^[a-z]+$/);
    await expect(getDb().$executeRaw`SELECT admin_create_plan(${seller}, 'x', 'x', 'x', 1, '{}'::jsonb, true)`).rejects.toThrow("only a platform admin");
  });

  it("takes a product off sale until staff allow it again", async () => {
    const own = (await findMembership(seller, `${run}-c`))!.store;
    const product = { title: "Copy bag", description: "", status: "ACTIVE" as const };
    const { id } = await createProduct(own, product, { sku: "", size: "", colour: "", price: "500", stock: "1" });
    const row = () => admin.product.findUniqueOrThrow({ where: { id } });
    await expect(holdProduct(seller, shop, id, "x")).rejects.toThrow("Only FashionOS staff");
    await expect(holdProduct(staff, shop, id, " ")).rejects.toThrow("Write why");
    await expect(holdProduct(staff, rival, id, "x")).rejects.toThrow("no longer exists");
    await holdProduct(staff, shop, id, "The photos belong to another brand");
    expect(await row()).toMatchObject({ status: "DRAFT", blockedReason: "The photos belong to another brand." });
    await expect(updateProduct(own, id, product)).rejects.toThrow("took this product off sale: The photos belong to another brand. ");
    await expect(duplicateProduct(own, id)).rejects.toThrow("off sale");
    await updateProduct(own, id, { ...product, status: "DRAFT", title: "Own bag" });
    await expect(admin.product.update({ where: { id }, data: { status: "ACTIVE" } })).rejects.toThrow();
    await holdProduct(staff, shop, id, null);
    await updateProduct(own, id, product);
    expect(await row()).toMatchObject({ status: "ACTIVE", blockedReason: "" });
  });

  it("corrects a name and an email", async () => {
    await expect(correctPerson(seller, other, { name: "x", email: "x@example.test" })).rejects.toThrow("Only FashionOS staff");
    await expect(correctPerson(staff, other, { name: "Other", email: "nope" })).rejects.toThrow("email address");
    await expect(correctPerson(staff, other, { name: "Other", email: `${seller}@example.test` })).rejects.toThrow("Another account");
    await expect(correctPerson(staff, other, { name: "Other", email: `${other}@example.test` })).rejects.toThrow("Nothing was changed");
    const open = () => admin.session.count({ where: { userId: other } });
    await admin.session.create({ data: { id: `${run}-s3`, token: `${run}-t3`, userId: other, expiresAt: new Date(Date.now() + 60_000) } });
    await correctPerson(staff, other, { name: "Kavi", email: `${other}@example.test` });
    expect(await open()).toBe(1);
    await correctPerson(staff, other, { name: "Kavi", email: ` New-${other}@Example.test ` });
    expect([await open(), (await admin.user.findUniqueOrThrow({ where: { id: other } })).email]).toEqual([0, `new-${other}@example.test`]);
    await admin.user.update({ where: { id: other }, data: { isPlatformAdmin: true } });
    await expect(correctPerson(staff, other, { name: "x", email: "x@example.test" })).rejects.toThrow("themselves");
    await admin.user.update({ where: { id: other }, data: { isPlatformAdmin: false } });
  });

  it("gives a shop to another owner", async () => {
    const buyer = `${run}-buyer`;
    await admin.user.create({ data: { id: buyer, name: "Buyer", email: `${buyer}@example.test` } });
    const roles = async () => Object.fromEntries((await admin.membership.findMany({ where: { storeId: shop } })).map((m) => [m.userId, m.role]));
    await expect(giveShopTo(seller, shop, { email: `${buyer}@example.test`, keep: "on" })).rejects.toThrow("Only FashionOS staff");
    await expect(giveShopTo(staff, shop, { email: "nobody@example.test", keep: "on" })).rejects.toThrow("sign up first");
    await expect(giveShopTo(staff, shop, { email: `new-${other}@example.test`, keep: "on" })).rejects.toThrow("already have a shop");
    await expect(giveShopTo(staff, shop, { email: `${seller}@example.test`, keep: "on" })).rejects.toThrow("own this shop already");
    await giveShopTo(staff, shop, { email: `${buyer}@example.test`, keep: "on" });
    expect(await roles()).toEqual({ [seller]: "MANAGER", [buyer]: "OWNER" });
    await giveShopTo(staff, shop, { email: `${seller}@example.test`, keep: null });
    expect(await roles()).toEqual({ [seller]: "OWNER" });
  });
});
