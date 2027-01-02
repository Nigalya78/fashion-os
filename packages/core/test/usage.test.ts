import { createClient, disconnectDb, getDb, withStore } from "@fashionos/db";
import { afterAll, expect, it } from "vitest";
import { createStore } from "../src/stores";
import { planUsage } from "../src/usage";

const admin = createClient(process.env.TEST_ADMIN_URL!);
const run = `use-${Date.now().toString(36)}`;
afterAll(async () => {
  await admin.$disconnect();
  await disconnectDb();
});

it("shows what is nearly used up first, and leaves out what has no limit", async () => {
  await admin.user.createMany({ data: [run, `${run}-s`].map((id) => ({ id, name: "n", email: `${id}@example.test` })) });
  const { id } = await createStore(run, { name: "Usage", slug: run });
  await admin.membership.create({ data: { userId: `${run}-s`, storeId: id, role: "STAFF" } });
  await admin.store.update({ where: { id }, data: { planOverrides: { products: 4, categories: -1, photoMb: 2, staffLogins: 2 } } });
  await withStore(id, async (tx) => {
    await tx.product.createMany({ data: [1, 2, 3, 4].map((n) => ({ storeId: id, title: `P${n}`, slug: `p${n}`, status: n === 4 ? "ARCHIVED" as const : "DRAFT" as const })) });
    await tx.storedPhoto.create({ data: { storeId: id, key: run, bytes: 2 * 1024 * 1024 } });
  });
  const store = await getDb().store.findUniqueOrThrow({ where: { id }, include: { plan: true } });
  expect((await planUsage(store)).map((u) => [u.key, u.part, u.text])).toEqual([["photoMb", 1, "2 MB of 2 MB"], ["products", 0.75, "3 of 4"], ["staffLogins", 0.5, "1 of 2"]]);
});
