import { Prisma, withStore, type Tx } from "@fashionos/db";
import { z } from "zod";
import { isId } from "./ids";
import { deleteImage, ImageError, saveImage } from "./media";
import { getLimits, hasRoom, type PlanSource } from "./plans";
import { findMembership } from "./stores";

export const PAGE_SIZE = 24;
export const MAX_PHOTOS = 8;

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
  fit: text(60),
  washCare: text(200),
  /** Left out, the saved chart is kept. */
  sizeChart: z.string().max(4000, "The size chart is too large").optional(),
});

const measure = z.number().min(1, "Measurements must be between 1 and 200").max(200, "Measurements must be between 1 and 200").optional();
const sizeChartSchema = z.array(z.object({
  size: z.string().trim().min(1, "Name every size in the chart").max(30),
  bust: measure,
  waist: measure,
  hip: measure,
  length: measure,
}), { message: "Check the size chart" }).max(20, "Use at most 20 sizes in the chart");

export type SizeRow = z.infer<typeof sizeChartSchema>[number];

const variantSchema = z.object({
  sku: z.string().trim().min(1, "Enter an SKU (your item code)").max(60),
  size: text(30),
  colour: text(30),
  colourHex: z.string().regex(/^(#[0-9a-fA-F]{6})?$/, "Pick a colour").optional(),
  price: z.string({ message: "Enter a price" }),
  /** The crossed-out price. Blank clears it. */
  mrp: z.string().optional(),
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
  const { price, mrp, previousStock, ...rest } = parse(variantSchema, input);
  const pricePaise = rupeesToPaise(price);
  if (!pricePaise) throw new CatalogueError("The price must be more than zero", "price");
  let mrpPaise: number | null | undefined;
  if (mrp !== undefined) mrpPaise = mrp.trim() ? rupeesToPaise(mrp) : null;
  if (mrpPaise != null && mrpPaise < pricePaise) throw new CatalogueError("MRP cannot be less than the selling price", "mrp");
  // No colour, or the picker left on its grey placeholder, means no swatch.
  if (rest.colourHex !== undefined && (!rest.colour || rest.colourHex === "#d6d3d1")) rest.colourHex = "";
  return { data: { ...rest, pricePaise, mrpPaise }, previousStock };
};

/** A batch from the size and colour builder, checked against itself. */
function toVariants(input: unknown) {
  const list = Array.isArray(input) ? input : [input];
  if (!list.length) throw new CatalogueError("Add at least one size or colour");
  if (list.length > 300) throw new CatalogueError("Add at most 300 sizes and colours at a time");
  const variants = list.map((item) => toVariant(item).data);
  const seen = new Set<string>();
  const skus = new Set<string>();
  for (const v of variants) {
    const key = JSON.stringify([v.size.toLowerCase(), v.colour.toLowerCase()]);
    if (seen.has(key)) throw new CatalogueError("The same size and colour is listed twice", "size");
    if (skus.has(v.sku)) throw new CatalogueError("Each size and colour needs its own SKU", "sku");
    seen.add(key);
    skus.add(v.sku);
  }
  return variants;
}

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

const categoryDetails = z.object({
  description: text(300),
  isVisible: z.boolean().default(true),
});

async function assertNewName(tx: Tx, name: string, id?: string) {
  if (await tx.category.findFirst({ where: { name: { equals: name, mode: "insensitive" }, ...(id && { id: { not: id } }) } })) {
    throw new CatalogueError("You already have that category", "name");
  }
}

export function createCategory(shop: Shop, name: unknown, details: unknown = {}) {
  const value = parse(categoryName, name);
  const extra = parse(categoryDetails, details);
  return withStore(shop.id, async (tx) => {
    await lockCatalogue(tx, shop.id);
    await assertNewName(tx, value);
    const count = await tx.category.count();
    if (!hasRoom(shop, "categories", count)) {
      throw new CatalogueError(`Your plan allows ${getLimits(shop).categories} categories`, "name");
    }
    const slug = await freeSlug((where) => tx.category.findMany({ where, select: { slug: true } }), slugify(value));
    const last = await tx.category.aggregate({ _max: { position: true } });
    return tx.category.create({ data: { ...extra, storeId: shop.id, name: value, slug, position: (last._max.position ?? -1) + 1 } });
  });
}

/** The slug is kept, so shared links keep working. */
export async function updateCategory(shop: Shop, categoryId: string, name: unknown, details: unknown) {
  assertId(categoryId);
  const value = parse(categoryName, name);
  const extra = parse(categoryDetails, details);
  return withStore(shop.id, async (tx) => {
    await lockCatalogue(tx, shop.id);
    await assertNewName(tx, value, categoryId);
    const { count } = await tx.category.updateMany({ where: { id: categoryId }, data: { ...extra, name: value } });
    if (!count) throw new CatalogueError("That category no longer exists");
  });
}

/** Swaps a category with its neighbour in the shop menu. */
export async function moveCategory(shop: Shop, categoryId: string, direction: "up" | "down") {
  assertId(categoryId);
  return withStore(shop.id, async (tx) => {
    await lockCatalogue(tx, shop.id);
    const rows = await tx.category.findMany({ orderBy: [{ position: "asc" }, { name: "asc" }], select: { id: true, position: true } });
    const from = rows.findIndex((r) => r.id === categoryId);
    const to = direction === "up" ? from - 1 : from + 1;
    if (from < 0 || to < 0 || to >= rows.length) return;
    [rows[from], rows[to]] = [rows[to]!, rows[from]!];
    // Older rows share position 0, so number only what is out of place.
    for (const [position, row] of rows.entries()) {
      if (row.position !== position) await tx.category.update({ where: { id: row.id }, data: { position } });
    }
  });
}

/** Products stay; they just lose the category. */
export async function deleteCategory(shop: Shop, categoryId: string) {
  assertId(categoryId);
  const imageKey = await withStore(shop.id, async (tx) => {
    const current = await tx.category.findFirst({ where: { id: categoryId }, select: { imageKey: true } });
    await tx.product.updateMany({ where: { categoryId }, data: { categoryId: null } });
    await tx.category.deleteMany({ where: { id: categoryId } });
    return current?.imageKey;
  });
  if (imageKey) await deleteImage(imageKey);
}

export function listCategories(storeId: string, { activeOnly = false } = {}) {
  return withStore(storeId, (tx) =>
    tx.category.findMany({
      where: activeOnly ? { isVisible: true } : {},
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
  const { categoryId, fabric, occasion, neck, sleeve, fit, washCare, sizeChart, ...rest } = parse(productSchema, input);
  if (categoryId && !(await tx.category.findFirst({ where: { id: categoryId } }))) {
    throw new CatalogueError("That category no longer exists", "categoryId");
  }
  return {
    ...rest,
    categoryId: categoryId || null,
    attributes: { fabric, occasion, neck, sleeve, fit, washCare },
    ...(sizeChart !== undefined && { sizeChart: parse(sizeChartSchema, parseJson(sizeChart)) }),
  };
}

function parseJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    throw new CatalogueError("Reload the page and try again");
  }
}

function friendly(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    throw new CatalogueError("That SKU is already used by another item", "sku");
  }
  throw error;
}

function assertVariantRoom(shop: Shop, have: number, adding: number) {
  if (!hasRoom(shop, "variantsPerProduct", have + adding - 1)) {
    throw new CatalogueError(`Your plan allows ${getLimits(shop).variantsPerProduct} sizes and colours per product`);
  }
}

/** A product is created together with its sizes and colours. */
export function createProduct(shop: Shop, product: unknown, variantInput: unknown) {
  const variants = toVariants(variantInput);
  return withStore(shop.id, async (tx) => {
    await lockCatalogue(tx, shop.id);
    const data = await productData(tx, product);
    if (data.status !== "ARCHIVED") await assertRoomForProduct(tx, shop);
    assertVariantRoom(shop, 0, variants.length);
    const slug = await freeSlug((where) => tx.product.findMany({ where, select: { slug: true } }), slugify(data.title));
    const created = await tx.product.create({ data: { ...data, slug, storeId: shop.id } });
    await tx.variant.createMany({ data: variants.map((v) => ({ ...v, productId: created.id, storeId: shop.id })) });
    return created;
  }).catch(friendly);
}

/** Adds several sizes and colours at once. All are saved, or none. */
export async function addVariants(shop: Shop, productId: string, input: unknown) {
  assertId(productId);
  const variants = toVariants(input);
  return withStore(shop.id, async (tx) => {
    await lockCatalogue(tx, shop.id);
    if (!(await tx.product.findFirst({ where: { id: productId }, select: { id: true } }))) {
      throw new CatalogueError("Product not found");
    }
    const current = await tx.variant.findMany({ where: { productId }, select: { size: true, colour: true } });
    assertVariantRoom(shop, current.length, variants.length);
    const key = (v: { size: string; colour: string }) => JSON.stringify([v.size.toLowerCase(), v.colour.toLowerCase()]);
    const taken = new Set(current.map(key));
    if (variants.some((v) => taken.has(key(v)))) throw new CatalogueError("This product already has that size and colour", "size");
    await tx.variant.createMany({ data: variants.map((v) => ({ ...v, productId, storeId: shop.id })) });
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

// ---------- photos ----------

async function store(shop: Shop, bytes: Uint8Array) {
  try {
    return await saveImage(shop.id, bytes);
  } catch (error) {
    if (error instanceof ImageError) throw new CatalogueError(error.message, "file");
    throw error;
  }
}

async function assertRoomForPhoto(tx: Tx, productId: string) {
  if (!(await tx.product.findFirst({ where: { id: productId }, select: { id: true } }))) {
    throw new CatalogueError("Product not found");
  }
  if ((await tx.productImage.count({ where: { productId } })) >= MAX_PHOTOS) {
    throw new CatalogueError(`A product can have ${MAX_PHOTOS} photos`);
  }
}

export async function addProductImage(shop: Shop, productId: string, bytes: Uint8Array) {
  assertId(productId);
  // Checked before the slow work, and again under the lock.
  await withStore(shop.id, (tx) => assertRoomForPhoto(tx, productId));
  const key = await store(shop, bytes);
  try {
    await withStore(shop.id, async (tx) => {
      await lockCatalogue(tx, shop.id);
      await assertRoomForPhoto(tx, productId);
      const last = await tx.productImage.aggregate({ where: { productId }, _max: { position: true } });
      await tx.productImage.create({ data: { storeId: shop.id, productId, key, position: (last._max.position ?? -1) + 1 } });
    });
  } catch (error) {
    await deleteImage(key);
    throw error;
  }
}

export async function removeProductImage(shop: Shop, productId: string, imageId: string) {
  assertId(productId);
  assertId(imageId);
  const key = await withStore(shop.id, async (tx) => {
    const image = await tx.productImage.findFirst({ where: { id: imageId, productId } });
    if (image) await tx.productImage.deleteMany({ where: { id: imageId } });
    return image?.key;
  });
  if (key) await deleteImage(key);
}

/** The first photo is the one shown in listings. */
export async function makeMainImage(shop: Shop, productId: string, imageId: string) {
  assertId(productId);
  assertId(imageId);
  return withStore(shop.id, async (tx) => {
    await lockCatalogue(tx, shop.id);
    const first = await tx.productImage.aggregate({ where: { productId }, _min: { position: true } });
    await tx.productImage.updateMany({ where: { id: imageId, productId }, data: { position: (first._min.position ?? 0) - 1 } });
  });
}

/** Ties a photo to a colour, so choosing that colour shows it. */
export async function setImageColour(shop: Shop, productId: string, imageId: string, colour: unknown) {
  assertId(productId);
  assertId(imageId);
  const value = parse(z.string().trim().max(30), colour);
  return withStore(shop.id, async (tx) => {
    await tx.productImage.updateMany({ where: { id: imageId, productId }, data: { colour: value } });
  });
}

/** Sets the category's picture, or removes it when `bytes` is null. */
export async function setCategoryImage(shop: Shop, categoryId: string, bytes: Uint8Array | null) {
  assertId(categoryId);
  const find = (tx: Tx) => tx.category.findFirst({ where: { id: categoryId }, select: { imageKey: true } });
  if (!(await withStore(shop.id, find))) throw new CatalogueError("That category no longer exists");
  const imageKey = bytes ? await store(shop, bytes) : "";
  const old = await withStore(shop.id, async (tx) => {
    await lockCatalogue(tx, shop.id);
    const current = await find(tx);
    await tx.category.updateMany({ where: { id: categoryId }, data: { imageKey } });
    return current?.imageKey;
  });
  if (old) await deleteImage(old);
}

// ---------- reading ----------

const byPosition = [{ position: "asc" }, { id: "asc" }] satisfies Prisma.ProductImageOrderByWithRelationInput[];

interface ListOptions {
  cursor?: string;
  categorySlug?: string;
  activeOnly?: boolean;
  /** Matches the product name or an SKU. */
  search?: string;
  categoryId?: string;
  status?: string;
}

/** Newest first, a page at a time, by cursor. */
export async function listProducts(storeId: string, { cursor, categorySlug, activeOnly, search, categoryId, status }: ListOptions = {}) {
  const term = search?.trim().slice(0, 60);
  const contains = { contains: term, mode: "insensitive" as const };
  const rows = await withStore(storeId, (tx) =>
    tx.product.findMany({
      where: {
        ...(activeOnly && { status: "ACTIVE" }),
        ...(categorySlug && { category: { slug: categorySlug } }),
        ...(isId(categoryId) && { categoryId }),
        ...((status === "DRAFT" || status === "ARCHIVED" || status === "ACTIVE") && !activeOnly && { status }),
        ...(term && { OR: [{ title: contains }, { variants: { some: { sku: contains } } }] }),
      },
      include: { variants: { orderBy: { pricePaise: "asc" } }, category: true, images: { orderBy: byPosition, take: 1 } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: PAGE_SIZE + 1,
      ...(isId(cursor) && { cursor: { id: cursor }, skip: 1 }),
    }),
  );
  const products = rows.slice(0, PAGE_SIZE);
  return { products, nextCursor: rows.length > PAGE_SIZE ? products.at(-1)!.id : null };
}

const detail = {
  variants: { orderBy: [{ colour: "asc" }, { pricePaise: "asc" }] },
  category: true,
  images: { orderBy: byPosition },
} satisfies Prisma.ProductInclude;

export function getProduct(storeId: string, id: string) {
  return withStore(storeId, (tx) => tx.product.findFirst({ where: { id }, include: detail }));
}

export function getActiveProduct(storeId: string, slug: string) {
  return withStore(storeId, (tx) => tx.product.findFirst({ where: { slug, status: "ACTIVE" }, include: detail }));
}
