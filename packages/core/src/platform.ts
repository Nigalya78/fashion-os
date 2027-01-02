import { getDb, Prisma, type StoreStatus } from "@fashionos/db";
import { z } from "zod";
import { rupeesToPaise, CatalogueError } from "./catalogue";
import { isId } from "./ids";
import { formatPaise } from "./money";
import { newStoreSchema } from "./stores";

// What FashionOS staff can change about a shop or a plan. Every change is recorded.

export class PlatformError extends Error {}

export const RAISABLE = {
  products: "Products",
  categories: "Categories",
  variantsPerProduct: "Sizes and colours per product",
  staffLogins: "Staff logins",
  photoMb: "Photo storage in MB (1024 is 1 GB)",
} as const;
export type Raisable = keyof typeof RAISABLE;

const STATUSES: StoreStatus[] = ["ACTIVE", "READ_ONLY", "PAUSED"];

/** Inside a transaction, before anything is changed. */
export async function requireStaff(tx: Prisma.TransactionClient, actorId: string) {
  const actor = isId(actorId) ? await tx.user.findUnique({ where: { id: actorId }, select: { isPlatformAdmin: true } }) : null;
  if (!actor?.isPlatformAdmin) throw new PlatformError("Only FashionOS staff can do this");
}

/** Checked here as well as on the page, then the shop is changed and logged together. */
export async function change(
  actorId: string,
  storeId: string,
  action: string,
  edit: (store: { status: StoreStatus; planId: string; planOverrides: Prisma.JsonValue }, tx: Prisma.TransactionClient) =>
    Promise<{ data: Prisma.StoreUncheckedUpdateInput; log: Prisma.InputJsonObject }>,
) {
  if (!isId(actorId) || !isId(storeId)) throw new PlatformError("Reload the page and try again");
  await getDb().$transaction(async (tx) => {
    await requireStaff(tx, actorId);
    await tx.$executeRaw`SELECT 1 FROM "Store" WHERE "id" = ${storeId} FOR UPDATE`;
    const store = await tx.store.findUnique({ where: { id: storeId }, select: { status: true, planId: true, planOverrides: true } });
    if (!store) throw new PlatformError("That shop no longer exists");
    const { data, log } = await edit(store, tx);
    await tx.store.update({ where: { id: storeId }, data });
    await tx.auditLog.create({ data: { actorId, storeId, action, data: log } });
  });
}

export async function setShopStatus(actorId: string, storeId: string, status: unknown, reason: unknown) {
  const next = STATUSES.find((s) => s === status);
  if (!next) throw new PlatformError("Choose a status");
  const why = String(reason ?? "").trim().slice(0, 200);
  if (next !== "ACTIVE" && !why) throw new PlatformError("Write why, so the next person knows");
  await change(actorId, storeId, "store.status", async (store) => {
    if (store.status === next) throw new PlatformError("The shop already has that status");
    // Whatever staff choose now holds: a payment no longer changes it.
    return { data: { status: next, opensOnPayment: false }, log: { from: store.status, to: next, ...(why && { reason: why }) } };
  });
}

/** A new plan starts at its own price, so any locked price is dropped. */
export async function setShopPlan(actorId: string, storeId: string, planId: unknown) {
  await change(actorId, storeId, "store.plan", async (store, tx) => {
    const plans = await tx.plan.findMany({ where: { id: { in: [store.planId, String(planId)] } } });
    const to = plans.find((p) => p.id === planId);
    if (!to) throw new PlatformError("Choose a plan");
    if (to.id === store.planId) throw new PlatformError("The shop is already on that plan");
    const { lockedPricePaise: _, lockedUntil: __, ...limits } = store.planOverrides as Record<string, Prisma.InputJsonValue>;
    return { data: { planId: to.id, planOverrides: limits }, log: { from: plans.find((p) => p.id === store.planId)!.name, to: to.name } };
  });
}

const limit = z.union([z.literal(""), z.coerce.number().int().min(0).max(100_000)]);

/** Extra room for one shop. A blank box goes back to what the plan allows. */
export async function setShopLimits(actorId: string, storeId: string, input: Record<string, unknown>) {
  const wanted = Object.keys(RAISABLE).map((name) => {
    const value = limit.safeParse(String(input[name] ?? "").trim());
    if (!value.success) throw new PlatformError(`${RAISABLE[name as Raisable]}: enter a whole number up to 100000`);
    return [name, value.data] as const;
  });
  await change(actorId, storeId, "store.limits", async (store) => {
    const overrides = { ...(store.planOverrides as Record<string, Prisma.InputJsonValue>) };
    for (const [name, value] of wanted) {
      if (value === "") delete overrides[name];
      else overrides[name] = value;
    }
    return { data: { planOverrides: overrides }, log: Object.fromEntries(wanted.map(([name, value]) => [name, value === "" ? "plan" : value])) };
  });
}

/** A new name or web address. The old address stops working at once. */
export async function setShopIdentity(actorId: string, storeId: string, input: { name: unknown; slug: unknown }) {
  const wanted = newStoreSchema.safeParse({ name: String(input.name ?? ""), slug: String(input.slug ?? "") });
  if (!wanted.success) throw new PlatformError(wanted.error.issues[0]!.message);
  const { name, slug } = wanted.data;
  try {
    await change(actorId, storeId, "store.identity", async (_, tx) => {
      const had = await tx.store.findUniqueOrThrow({ where: { id: storeId }, select: { name: true, slug: true } });
      if (had.name === name && had.slug === slug) throw new PlatformError("Nothing was changed");
      return { data: { name, slug }, log: { ...(had.name !== name && { name, oldName: had.name }), ...(had.slug !== slug && { slug, oldSlug: had.slug }) } };
    });
  } catch (error) {
    throw error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" ? new PlatformError("Another shop has that address") : error;
  }
}

/** Something for other staff to know. Sellers never see it. */
export async function addShopNote(actorId: string, storeId: string, text: unknown) {
  const note = String(text ?? "").trim().slice(0, 500);
  if (!note) throw new PlatformError("Write the note");
  await change(actorId, storeId, "store.note", async () => ({ data: {}, log: { note } }));
}

const allowed = z.union([z.literal("").transform(() => -1), z.coerce.number().int().min(0).max(100_000)]);

/** The price holds from each shop's next payment. Blank limits mean no limit. */
export async function savePlan(actorId: string, planId: string, input: Record<string, unknown>) {
  const name = String(input.name ?? "").trim();
  if (!name || name.length > 40) throw new PlatformError("Name: use 1 to 40 characters");
  let pricePaise = 0;
  try {
    pricePaise = rupeesToPaise(String(input.price ?? "").trim());
  } catch (error) {
    throw error instanceof CatalogueError ? new PlatformError(error.message) : error;
  }
  if (pricePaise < 100) throw new PlatformError("Enter the price for a month");
  const limits: Record<string, number | boolean> = { fullReports: input.fullReports === "on" };
  for (const [key, label] of Object.entries(RAISABLE)) {
    const value = allowed.safeParse(String(input[key] ?? "").trim());
    if (!value.success) throw new PlatformError(`${label}: enter a whole number up to 100000, or leave it blank for no limit`);
    limits[key] = value.data;
  }
  const isPublic = input.isPublic === "on";
  await getDb().$transaction(async (tx) => {
    await requireStaff(tx, actorId);
    const had = isId(planId) ? await tx.plan.findUnique({ where: { id: planId } }) : null;
    if (!had) throw new PlatformError("That plan no longer exists");
    if (!isPublic && !(await tx.plan.count({ where: { isPublic: true, id: { not: planId } } }))) throw new PlatformError("Sellers need at least one plan to choose");
    // The app itself may not write to this table. The function checks the admin again.
    await tx.$executeRaw`SELECT admin_save_plan(${actorId}, ${planId}, ${name}, ${pricePaise}::int, ${JSON.stringify(limits)}::jsonb, ${isPublic})`;
    await tx.auditLog.create({ data: { actorId, action: "plan.saved", data: { plan: name, price: formatPaise(pricePaise), ...(had.pricePaise !== pricePaise && { oldPrice: formatPaise(had.pricePaise) }), offered: isPublic } } });
  });
}
