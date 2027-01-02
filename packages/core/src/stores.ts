import { getDb, Prisma, setStoreContext } from "@fashionos/db";
import { z } from "zod";
import { parseHost } from "./host";
import { storeSlugSchema } from "./slug";

export const FOUNDING_PLACES = 50;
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
      // Serialise sign-ups so two shops cannot both take the last founding place.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('founding-places'))::text`;
      // One subscription, one shop: an account owns at most one.
      if (await tx.membership.findFirst({ where: { userId, role: "OWNER" }, select: { id: true } })) {
        throw new ShopLimitError();
      }
      const founding = await tx.plan.findUniqueOrThrow({ where: { code: "founding" } });
      // Somebody who never paid does not keep a place for ever.
      const taken = await tx.store.count({ where: { planId: founding.id, NOT: { opensOnPayment: true, createdAt: { lt: new Date(Date.now() - 7 * 86_400_000) } } } });
      const isFounding = taken < FOUNDING_PLACES;
      const plan = isFounding ? founding : await tx.plan.findUniqueOrThrow({ where: { code: "starter" } });

      // Price promise: the founding price is fixed for 12 months.
      const lockedUntil = new Date();
      lockedUntil.setFullYear(lockedUntil.getFullYear() + 1);

      const store = await tx.store.create({
        data: {
          name,
          slug,
          planId: plan.id,
          ...(payFirst && { status: "PAUSED", opensOnPayment: true }),
          planOverrides: isFounding ? { lockedPricePaise: plan.pricePaise, lockedUntil: lockedUntil.toISOString() } : {},
          memberships: { create: { userId, role: "OWNER" } },
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: userId,
          storeId: store.id,
          action: "store.created",
          data: isFounding
            ? { plan: plan.code, lockedPricePaise: plan.pricePaise, lockedUntil: lockedUntil.toISOString() }
            : { plan: plan.code },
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
