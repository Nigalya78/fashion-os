import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, disconnectDb, getDb, withStore } from "../src";

const admin = createClient(process.env.TEST_ADMIN_URL!);
const run = Date.now().toString(36);
let shopA: string;
let shopB: string;
let productB: string;
let categoryB: string;

async function makeShop(slug: string) {
  const plan = await admin.plan.findUniqueOrThrow({ where: { code: "starter" } });
  const store = await admin.store.create({ data: { slug, name: slug, planId: plan.id } });
  return store.id;
}

beforeAll(async () => {
  shopA = await makeShop(`iso-a-${run}`);
  shopB = await makeShop(`iso-b-${run}`);
  await withStore(shopA, (tx) => tx.product.create({ data: { storeId: shopA, title: "A saree", slug: "saree" } }));
  await withStore(shopB, async (tx) => {
    categoryB = (await tx.category.create({ data: { storeId: shopB, name: "Silk", slug: "silk" } })).id;
    productB = (await tx.product.create({ data: { storeId: shopB, title: "B saree", slug: "saree" } })).id;
  });
});

afterAll(async () => {
  await admin.$disconnect();
  await disconnectDb();
});

describe("two shops cannot touch each other's data", () => {
  it("reads only its own rows, even with no filter", async () => {
    const rows = await withStore(shopA, (tx) => tx.product.findMany());
    expect(rows.map((r) => r.title)).toEqual(["A saree"]);
  });

  it("cannot read another shop's row by id or by storeId", async () => {
    await withStore(shopA, async (tx) => {
      expect(await tx.product.findUnique({ where: { id: productB } })).toBeNull();
      expect(await tx.product.findMany({ where: { storeId: shopB } })).toEqual([]);
    });
  });

  it("cannot update or delete another shop's rows", async () => {
    await withStore(shopA, async (tx) => {
      expect((await tx.product.updateMany({ where: { id: productB }, data: { title: "x" } })).count).toBe(0);
      expect((await tx.product.deleteMany({ where: { id: productB } })).count).toBe(0);
    });
    const untouched = await admin.product.findUnique({ where: { id: productB } });
    expect(untouched?.title).toBe("B saree");
  });

  it("cannot insert a row into another shop", async () => {
    await expect(
      withStore(shopA, (tx) => tx.product.create({ data: { storeId: shopB, title: "planted", slug: "planted" } })),
    ).rejects.toThrow();
  });

  it("cannot link its own row to another shop's row", async () => {
    await expect(
      withStore(shopA, (tx) =>
        tx.product.create({ data: { storeId: shopA, categoryId: categoryB, title: "t", slug: "t" } }),
      ),
    ).rejects.toThrow();
    await expect(
      withStore(shopA, (tx) =>
        tx.variant.create({ data: { storeId: shopA, productId: productB, sku: "S1", pricePaise: 1 } }),
      ),
    ).rejects.toThrow();
  });

  it("sees nothing without a shop context, including right after one", async () => {
    await withStore(shopA, (tx) => tx.product.findMany());
    expect(await getDb().product.findMany()).toEqual([]);
  });

  it("keeps contexts apart under concurrency", async () => {
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        withStore(i % 2 ? shopA : shopB, (tx) => tx.product.findMany()).then((rows) => rows[0]!.title),
      ),
    );
    results.forEach((title, i) => expect(title).toBe(i % 2 ? "A saree" : "B saree"));
  });
});

describe("database guard rails", () => {
  it("protects every table that has a storeId, except known platform tables", async () => {
    const unprotected = await admin.$queryRaw<{ name: string }[]>`
      SELECT c.relname::text AS name FROM pg_class c
      JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'storeId' AND NOT a.attisdropped
      WHERE c.relkind = 'r' AND c.relnamespace = 'public'::regnamespace
        AND NOT (c.relrowsecurity AND c.relforcerowsecurity)
      ORDER BY 1`;
    expect(unprotected.map((r) => r.name)).toEqual(["AuditLog", "Domain", "DomainOrder", "HelpRequest", "Invite", "Membership", "PlanPayment"]);
  });

  it("does not let the app edit plans, rewrite the audit log or make platform admins", async () => {
    const db = getDb();
    await expect(db.plan.updateMany({ data: { pricePaise: 1 } })).rejects.toThrow();
    await expect(db.auditLog.deleteMany()).rejects.toThrow();
    const user = { id: `guard-${run}`, name: "g", email: `guard-${run}@example.test` };
    await expect(db.user.create({ data: { ...user, isPlatformAdmin: true } })).rejects.toThrow();
    await db.user.create({ data: user });
    await expect(db.user.update({ where: { id: user.id }, data: { isPlatformAdmin: true } })).rejects.toThrow();
    expect((await admin.user.findUniqueOrThrow({ where: { id: user.id } })).isPlatformAdmin).toBe(false);
  });

  it("refuses negative stock", async () => {
    await expect(
      withStore(shopB, (tx) =>
        tx.variant.create({ data: { storeId: shopB, productId: productB, sku: "N", pricePaise: 100, stock: -1 } }),
      ),
    ).rejects.toThrow();
  });
});
