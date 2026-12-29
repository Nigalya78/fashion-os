import { Prisma, withStore, type Tx } from "@fashionos/db";
import { z } from "zod";
import { isId } from "./ids";
import { getLimits, hasRoom, type PlanSource } from "./plans";
import { findMembership } from "./stores";

export const PAGE_SIZE = 24;

/** An error whose message is safe and useful to show the shop owner. */
export class CatalogueError extends Error {
  /** `field` is the form input at fault. */
  constructor(message: string, readonly field?: string) {
    super(message);
  }
}

// ---------- input ----------

/** "1,299.50" rupees to 129950 paise, without floating point. */
export function rupeesToPaise(input: string): number {
  const match = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(input.trim().replaceAll(",", ""));
  if (!match) throw new CatalogueError("Enter a price such as 1299 or 1299.50", "price");
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

/** Keeps letters of any script, so Tamil names get readable addresses. */
export function slugify(text: string): string {
  const slug = text.normalize("NFC").toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").slice(0, 60).replace(/^-+|-+$/g, "");
  return slug || "item";
}

const text = (max: number) => z.string().trim().max(max).default("");
const categoryName = z.string({ message: "Enter a category name" }).trim()
  .min(2, "Enter a category name").max(60, "Use at most 60 characters")
  .regex(/[\p{L}\p{N}]/u, "Enter a category name");

const productSchema = z.object({
  title: z.string().trim().min(2, "Enter a product name").max(120, "Use at most 120 characters")
    .regex(/[\p{L}\p{N}]/u, "Enter a product name"),
  description: text(2000),
  categoryId: text(40),
  status: z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]).default("DRAFT"),
  fabric: text(60),
  occasion: text(60),
  neck: text(60),
  sleeve: text(60),
});

const variantSchema = z.object({
  sku: z.string().trim().min(1, "Enter an SKU (your item code)").max(60),
  size: text(30),
  colour: text(30),
  price: z.string({ message: "Enter a price" }),
  // Blank is an error, not zero.
  stock: z.preprocess(
    (v) => (String(v ?? "").trim() === "" ? undefined : Number(v)),
    z.number({ message: "Enter the stock count" }).int("Stock must be a whole number")
      .min(0, "Stock cannot be negative").max(1_000_000, "Stock is too large"),
  ),
  /** The stock shown when an edit form was opened. */
  previousStock: z.string().regex(/^\d{1,7}$/, "Reload the page and try again").optional(),
});

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new CatalogueError(issue?.message ?? "Check the form", issue?.path[0]?.toString());
  }
  return result.data;
}

const toVariant = (input: unknown) => {
  const { price, previousStock, ...rest } = parse(variantSchema, input);
  const pricePaise = rupeesToPaise(price);
  if (!pricePaise) throw new CatalogueError("The price must be more than zero", "price");
  return { data: { ...rest, pricePaise }, previousStock };
};

// ---------- access ----------

export interface Shop extends PlanSource {
  id: string;
}

/** Any member may manage the catalogue of an active shop. storeId comes from here only. */
export async function requireShop(userId: string, storeSlug: string, mode: "read" | "write" = "write") {
  const membership = await findMembership(userId, storeSlug);
  if (!membership) throw new CatalogueError("Shop not found");
  if (mode === "write" && membership.store.status !== "ACTIVE") {
    throw new CatalogueError("This shop is read-only at the moment");
  }
  return membership.store;
}

function assertId(value: unknown): asserts value is string {
  if (!isId(value)) throw new CatalogueError("Reload the page and try again");
}

// ---------- categories ----------

/** `base`, or `base-2` and so on. One query, however many share the name. */
async function freeSlug(find: (where: { OR: object[] }) => Promise<{ slug: string }[]>, base: string): Promise<string> {
  const rows = await find({ OR: [{ slug: base }, { slug: { startsWith: `${base}-` } }] });
  const taken = new Set(rows.map((r) => r.slug));
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  return slug;
}

/** Serialises catalogue writes per shop, so limits and slugs cannot be raced. */
async function lockCatalogue(tx: Tx, storeId: string) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${storeId}))::text`;
}

export function createCategory(shop: Shop, name: unknown) {
  const value = parse(categoryName, name);
  return withStore(shop.id, async (tx) => {
    await lockCatalogue(tx, shop.id);
    if (await tx.category.findFirst({ where: { name: { equals: value, mode: "insensitive" } } })) {
      throw new CatalogueError("You already have that category", "name");
    }
    if (!hasRoom(shop, "categories", await tx.category.count())) {
      throw new CatalogueError(`Your plan allows ${getLimits(shop).categories} categories`, "name");
    }
    const slug = await freeSlug((where) => tx.category.findMany({ where, select: { slug: true } }), slugify(value));
    return tx.category.create({ data: { storeId: shop.id, name: value, slug } });
  });
}

/** Products stay; they just lose the category. */
export async function deleteCategory(shop: Shop, categoryId: string) {
  assertId(categoryId);
  return withStore(shop.id, async (tx) => {
    await tx.product.updateMany({ where: { categoryId }, data: { categoryId: null } });
    await tx.category.deleteMany({ where: { id: categoryId } });
  });
}

export function listCategories(storeId: string, { activeOnly = false } = {}) {
  return withStore(storeId, (tx) =>
    tx.category.findMany({
      orderBy: [{ position: "asc" }, { name: "asc" }],
      include: { _count: { select: { products: activeOnly ? { where: { status: "ACTIVE" } } : true } } },
    }),
  );
}

// ---------- products ----------

/** Archived products do not count towards the plan. Call while holding the lock. */
async function assertRoomForProduct(tx: Tx, shop: Shop) {
  const max = getLimits(shop).products;
  if (max !== -1 && (await tx.product.count({ where: { status: { not: "ARCHIVED" } } })) >= max) {
    throw new CatalogueError(`Your plan allows ${max} products. Archive one or upgrade.`);
  }
}

async function productData(tx: Tx, input: unknown) {
  const { categoryId, fabric, occasion, neck, sleeve, ...rest } = parse(productSchema, input);
  if (categoryId && !(await tx.category.findFirst({ where: { id: categoryId } }))) {
    throw new CatalogueError("That category no longer exists", "categoryId");
  }
  return { ...rest, categoryId: categoryId || null, attributes: { fabric, occasion, neck, sleeve } };
}

function friendly(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    throw new CatalogueError("That SKU is already used by another item", "sku");
  }
  throw error;
}

/** A product is created together with its first size/colour. */
export function createProduct(shop: Shop, product: unknown, firstVariant: unknown) {
  const { data: variant } = toVariant(firstVariant);
  return withStore(shop.id, async (tx) => {
    await lockCatalogue(tx, shop.id);
    const data = await productData(tx, product);
    if (data.status !== "ARCHIVED") await assertRoomForProduct(tx, shop);
    const slug = await freeSlug((where) => tx.product.findMany({ where, select: { slug: true } }), slugify(data.title));
    const created = await tx.product.create({ data: { ...data, slug, storeId: shop.id } });
    await tx.variant.create({ data: { ...variant, productId: created.id, storeId: shop.id } });
    return created;
  }).catch(friendly);
}

/** The slug is kept, so links already shared on WhatsApp keep working. */
export async function updateProduct(shop: Shop, productId: string, product: unknown) {
  assertId(productId);
  return withStore(shop.id, async (tx) => {
    await lockCatalogue(tx, shop.id);
    const current = await tx.product.findFirst({ where: { id: productId } });
    if (!current) throw new CatalogueError("Product not found");
    const data = await productData(tx, product);
    if (current.status === "ARCHIVED" && data.status !== "ARCHIVED") await assertRoomForProduct(tx, shop);
    return tx.product.update({ where: { id: productId }, data });
  });
}

/** Adds a size/colour, or updates one when variantId is given. */
export function saveVariant(shop: Shop, productId: string, input: unknown, variantId?: string) {
  // previousStock guards against undoing a sale made since the form was opened.
  const { data, previousStock } = toVariant(input);
  assertId(productId);
  if (variantId !== undefined) assertId(variantId);
  return withStore(shop.id, async (tx) => {
    await lockCatalogue(tx, shop.id);
    if (!(await tx.product.findFirst({ where: { id: productId }, select: { id: true } }))) {
      throw new CatalogueError("Product not found");
    }
    const current = variantId ? await tx.variant.findFirst({ where: { id: variantId, productId } }) : null;
    if (!variantId && !hasRoom(shop, "variantsPerProduct", await tx.variant.count({ where: { productId } }))) {
      throw new CatalogueError(`Your plan allows ${getLimits(shop).variantsPerProduct} sizes and colours per product`);
    }
    let savedId = variantId;
    // Write first, so a reused SKU is reported as such. Any error below rolls this back.
    if (!variantId) {
      savedId = (await tx.variant.create({ data: { ...data, productId, storeId: shop.id } })).id;
    } else {
      const { count } = await tx.variant.updateMany({
        where: { id: variantId, productId, ...(previousStock !== undefined && { stock: Number(previousStock) }) },
        data,
      });
      if (!count) throw new CatalogueError("Stock has changed since you opened this page. Reload and try again.");
    }
    // Only a new or changed size and colour can collide.
    if (current && current.size === data.size && current.colour === data.colour) return;
    const twin = await tx.variant.findFirst({
      where: {
        productId,
        id: { not: savedId },
        size: { equals: data.size, mode: "insensitive" },
        colour: { equals: data.colour, mode: "insensitive" },
      },
      select: { id: true },
    });
    if (twin) throw new CatalogueError("This product already has that size and colour", "size");
  }).catch(friendly);
}

export async function deleteVariant(shop: Shop, productId: string, variantId: string) {
  assertId(productId);
  assertId(variantId);
  return withStore(shop.id, async (tx) => {
    await lockCatalogue(tx, shop.id);
    if ((await tx.variant.count({ where: { productId } })) <= 1) {
      throw new CatalogueError("A product needs at least one size or colour");
    }
    // Past orders keep their own copy of the name and price.
    if (await tx.variant.findFirst({ where: { id: variantId, productId } })) {
      await tx.orderItem.updateMany({ where: { variantId }, data: { variantId: null } });
      await tx.variant.deleteMany({ where: { id: variantId } });
    }
  });
}

// ---------- reading ----------

interface ListOptions {
  cursor?: string;
  categorySlug?: string;
  activeOnly?: boolean;
}

/** Newest first, a page at a time, by cursor. */
export async function listProducts(storeId: string, { cursor, categorySlug, activeOnly }: ListOptions = {}) {
  const rows = await withStore(storeId, (tx) =>
    tx.product.findMany({
      where: {
        ...(activeOnly && { status: "ACTIVE" }),
        ...(categorySlug && { category: { slug: categorySlug } }),
      },
      include: { variants: { orderBy: { pricePaise: "asc" } }, category: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: PAGE_SIZE + 1,
      ...(isId(cursor) && { cursor: { id: cursor }, skip: 1 }),
    }),
  );
  const products = rows.slice(0, PAGE_SIZE);
  return { products, nextCursor: rows.length > PAGE_SIZE ? products.at(-1)!.id : null };
}

const detail = { variants: { orderBy: [{ colour: "asc" }, { pricePaise: "asc" }] }, category: true } satisfies Prisma.ProductInclude;

export function getProduct(storeId: string, id: string) {
  return withStore(storeId, (tx) => tx.product.findFirst({ where: { id }, include: detail }));
}

export function getActiveProduct(storeId: string, slug: string) {
  return withStore(storeId, (tx) => tx.product.findFirst({ where: { slug, status: "ACTIVE" }, include: detail }));
}
