import { getDb, Prisma, setStoreContext } from "@fashionos/db";
import { z } from "zod";
import { parseHost } from "./host";
import { storeSlugSchema } from "./slug";

export class ShopLimitError extends Error {
  constructor() {
    super("Your account already has a shop. Each account can have one.");
  }
}

export const newStoreSchema = z.object({
  name: z.string({ message: "Enter the shop name" }).trim()
    .min(2, "Enter the shop name").max(80, "Use at most 80 characters")
    .regex(/[\p{L}\p{N}]/u, "Enter the shop name"),
  slug: storeSlugSchema,
});

export class SlugTakenError extends Error {
  constructor() {
    super("That address is already taken");
  }
}

/** Creates a shop with its owner and empty home page, all or nothing. With `payFirst` it stays closed until the first payment. */
export async function createStore(userId: string, input: z.input<typeof newStoreSchema>, { payFirst = false } = {}) {
  const { name, slug } = newStoreSchema.parse(input);
  try {
    return await getDb().$transaction(async (tx) => {
      // One at a time for each person, so that two clicks do not make two shops.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))::text`;
      // One subscription, one shop: an account owns at most one.
      if (await tx.membership.findFirst({ where: { userId, role: "OWNER" }, select: { id: true } })) {
        throw new ShopLimitError();
      }
      // The smaller pack, until the owner chooses while paying.
      const plan = await tx.plan.findUniqueOrThrow({ where: { code: "starter" } });
      const store = await tx.store.create({
        data: {
          name,
          slug,
          planId: plan.id,
          ...(payFirst && { status: "PAUSED", opensOnPayment: true }),
          memberships: { create: { userId, role: "OWNER" } },
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: userId,
          storeId: store.id,
          action: "store.created",
          data: { plan: plan.code },
        },
      });
      await setStoreContext(tx, store.id);
      await tx.page.create({ data: { storeId: store.id, slug: "home", title: "Home" } });
      return store;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new SlugTakenError();
    }
    throw error;
  }
}

/** The shop a public request is for, or null (which the storefront turns into a 404). */
export async function findStoreByHost(host: string, rootDomain: string) {
  const target = parseHost(host, rootDomain);
  if (!target) return null;
  const db = getDb();
  if (target.kind === "subdomain") {
    return db.store.findUnique({ where: { slug: target.slug } });
  }
  const domain = await db.domain.findUnique({
    where: { hostname: target.hostname },
    include: { store: true },
  });
  return domain?.status === "VERIFIED" ? domain.store : null;
}

export function listStoresForUser(userId: string) {
  return getDb().membership.findMany({
    where: { userId },
    include: { store: true },
    orderBy: { createdAt: "asc" },
  });
}

/** The dashboard's authorisation check: storeId comes from here, never from the request. */
export function findMembership(userId: string, storeSlug: string) {
  return getDb().membership.findFirst({
    where: { userId, store: { slug: storeSlug } },
    include: { store: { include: { plan: true } } },
  });
}
