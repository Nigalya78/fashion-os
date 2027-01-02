import { Prisma, withStore, type Tx } from "@fashionos/db";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { isId } from "./ids";
import { ImageError } from "./media";
import { deletePhoto, savePhoto } from "./photos";
import { getLimits, hasRoom, type PlanSource } from "./plans";
import { LOW_STOCK } from "./reports";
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
  /** Left blank, one is numbered automatically. */
  code: z.string().trim().toUpperCase().max(30, "Use at most 30 characters").regex(/^[\p{L}\p{N} ._\/-]*$/u, "Use letters, numbers, spaces and - . _ /").default(""),
  categoryId: text(40),
  status: z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]).default("DRAFT"),
  fabric: text(60),
  occasion: text(60),
  neck: text(60),
  sleeve: text(60),
  fit: text(60),
  washCare: text(200),
  /** The name of the seller's own variant type, if the product uses one. */
  optionName: text(20),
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
  /** Left blank, one is made up. */
  sku: text(60),
  size: text(30),
  colour: text(30),
  extra: z.string().trim().max(30).optional(),
  isActive: z.preprocess((v) => (v === undefined ? undefined : v === true || v === "true" || v === "on"), z.boolean().optional()),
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

/** A variant's identity: no product may list the same one twice. */
const variantKey = (v: { size: string; colour: string; extra?: string }) =>
  JSON.stringify([v.size.toLowerCase(), v.colour.toLowerCase(), (v.extra ?? "").toLowerCase()]);

const newSku = () => `SKU-${randomBytes(4).toString("hex").toUpperCase()}`;

const toVariant = (input: unknown) => {
  const { price, mrp, previousStock, ...rest } = parse(variantSchema, input);
  const pricePaise = rupeesToPaise(price);
  if (!pricePaise) throw new CatalogueError("The price must be more than zero", "price");
  let mrpPaise: number | null | undefined;
  if (mrp !== undefined) mrpPaise = mrp.trim() ? rupeesToPaise(mrp) : null;
  if (mrpPaise != null && mrpPaise < pricePaise) throw new CatalogueError("MRP cannot be less than the selling price", "mrp");
  // No colour, or the picker left on its grey placeholder, means no swatch.
  if (rest.colourHex !== undefined && (!rest.colour || rest.colourHex === "#d6d3d1")) rest.colourHex = "";
  rest.sku ||= newSku();
  return { data: { ...rest, pricePaise, mrpPaise }, previousStock };
};

/** A batch from the size and colour builder, checked against itself. */
function toVariants(input: unknown) {
  const list = Array.isArray(input) ? input : [input];
  if (!list.length) throw new CatalogueError("Add at least one size or colour");
  if (list.length > 300) throw new CatalogueError("Add at most 300 sizes and colours at a time");
  // Combinations the seller unticked are simply not created.
  const variants = list.map((item) => toVariant(item).data).filter((v) => v.isActive !== false);
  if (!variants.length) throw new CatalogueError("Tick at least one combination to sell");
  const seen = new Set<string>();
  const skus = new Set<string>();
  for (const v of variants) {
    const key = variantKey(v);
    if (seen.has(key)) throw new CatalogueError("The same size and colour is listed twice", "size");
    if (skus.has(v.sku)) throw new CatalogueError("Each size and colour needs its own SKU", "sku");
    seen.add(key);
    skus.add(v.sku);
  }
  return variants;
}

/** Shared with import.ts, so a file is held to the same rules as the form. */
export const catalogueRules = { parse, productSchema, categoryName, toVariant, variantKey, lockCatalogue, addCategory, friendly };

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

/** Call while holding the lock. */
async function addCategory(tx: Tx, shop: Shop, name: string, details: z.infer<typeof categoryDetails>) {
  await assertNewName(tx, name);
  const count = await tx.category.count();
  if (!hasRoom(shop, "categories", count)) {
    throw new CatalogueError(`Your plan allows ${getLimits(shop).categories} categories. Remove one, or move to a bigger pack under Your plan.`, "name");
  }
  const slug = await freeSlug((where) => tx.category.findMany({ where, select: { slug: true } }), slugify(name));
  const last = await tx.category.aggregate({ _max: { position: true } });
  return tx.category.create({ data: { ...details, storeId: shop.id, name, slug, position: (last._max.position ?? -1) + 1 } });
}

export function createCategory(shop: Shop, name: unknown, details: unknown = {}) {
  const value = parse(categoryName, name);
  const extra = parse(categoryDetails, details);
  return withStore(shop.id, async (tx) => {
    await lockCatalogue(tx, shop.id);
    return addCategory(tx, shop, value, extra);
  });
}

/** "+ New category" on the product form: the one with that name, or a new one. */
async function categoryNamed(tx: Tx, shop: Shop, name: unknown) {
  const value = parse(categoryName, name);
  const found = await tx.category.findFirst({ where: { name: { equals: value, mode: "insensitive" } }, select: { id: true } });
  return (found ?? (await addCategory(tx, shop, value, parse(categoryDetails, {})))).id;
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
  if (imageKey) await deletePhoto(shop.id, imageKey);
}

export function listCategories(storeId: string, { activeOnly = false } = {}) {
  return withStore(storeId, (tx) =>
    tx.category.findMany({
      where: activeOnly ? { isVisible: true } : {},
      orderBy: [{ position: "asc" }, { name: "asc" }],
      include: { _count: { select: { products: activeOnly ? { where: { status: "ACTIVE", variants: { some: { isActive: true } } } } : true } } },
    }),
  );
}

// ---------- products ----------

/** Archived products do not count towards the plan. Call while holding the lock. */
const heldWords = (reason: string) => `FashionOS took this product off sale: ${reason} Save it as a draft, and ask us on the Help page when it is put right.`;

async function assertRoomForProduct(tx: Tx, shop: Shop) {
  const max = getLimits(shop).products;
  if (max !== -1 && (await tx.product.count({ where: { status: { not: "ARCHIVED" } } })) >= max) {
    throw new CatalogueError(`Your plan allows ${max} products. Archive one, or move to a bigger pack under Your plan.`);
  }
}

async function productData(tx: Tx, shop: Shop, input: unknown) {
  const form = input as { categoryId?: unknown; newCategory?: unknown } | null;
  if (form?.categoryId === "new") input = { ...form, categoryId: await categoryNamed(tx, shop, form.newCategory) };
  const { categoryId, fabric, occasion, neck, sleeve, fit, washCare, sizeChart, optionName, code, ...rest } = parse(productSchema, input);
  if (categoryId && !(await tx.category.findFirst({ where: { id: categoryId } }))) {
    throw new CatalogueError("That category no longer exists", "categoryId");
  }
  return {
    ...rest,
    code,
    categoryId: categoryId || null,
    optionName,
    attributes: { fabric, occasion, neck, sleeve, fit, washCare },
    ...(sizeChart !== undefined && { sizeChart: parse(sizeChartSchema, parseJson(sizeChart)) }),
  };
}

/** The seller's code if it is free, otherwise the next number: P1001, P1002… Call under the lock. */
async function productCode(tx: Tx, wanted: string, productId?: string) {
  const taken = async (code: string) =>
    !!(await tx.product.findFirst({ where: { code, ...(productId && { id: { not: productId } }) }, select: { id: true } }));
  if (wanted) {
    if (await taken(wanted)) throw new CatalogueError("Another product already has that code", "code");
    return wanted;
  }
  let number = 1001 + (await tx.product.count());
  while (await taken(`P${number}`)) number++;
  return `P${number}`;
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
    const data = await productData(tx, shop, product);
    if (data.status !== "ARCHIVED") await assertRoomForProduct(tx, shop);
    assertVariantRoom(shop, 0, variants.length);
    const slug = await freeSlug((where) => tx.product.findMany({ where, select: { slug: true } }), slugify(data.title));
    const code = await productCode(tx, data.code);
    const created = await tx.product.create({ data: { ...data, code, slug, storeId: shop.id } });
    await tx.variant.createMany({ data: variants.map((v) => ({ ...v, productId: created.id, storeId: shop.id })) });
    return created;
  }).catch(friendly);
}

/** Adds several sizes and colours at once. All are saved, or none. */
export async function addVariants(shop: Shop, productId: string, input: unknown, optionName?: unknown) {
  assertId(productId);
  const name = parse(text(20), optionName);
  const variants = toVariants(input);
  return withStore(shop.id, async (tx) => {
    await lockCatalogue(tx, shop.id);
    if (!(await tx.product.findFirst({ where: { id: productId }, select: { id: true } }))) {
      throw new CatalogueError("Product not found");
    }
    const current = await tx.variant.findMany({ where: { productId }, select: { size: true, colour: true, extra: true } });
    assertVariantRoom(shop, current.length, variants.length);
    const taken = new Set(current.map(variantKey));
    if (variants.some((v) => taken.has(variantKey(v)))) throw new CatalogueError("This product already has that size and colour", "size");
    await tx.variant.createMany({ data: variants.map((v) => ({ ...v, productId, storeId: shop.id })) });
    if (name) await tx.product.update({ where: { id: productId }, data: { optionName: name } });
  }).catch(friendly);
}

/** The slug is kept, so links already shared on WhatsApp keep working. */
export async function updateProduct(shop: Shop, productId: string, product: unknown) {
  assertId(productId);
  return withStore(shop.id, async (tx) => {
    await lockCatalogue(tx, shop.id);
    const current = await tx.product.findFirst({ where: { id: productId } });
    if (!current) throw new CatalogueError("Product not found");
    const data = await productData(tx, shop, product);
    if (current.blockedReason && data.status === "ACTIVE") throw new CatalogueError(heldWords(current.blockedReason), "status");
    if (current.status === "ARCHIVED" && data.status !== "ARCHIVED") await assertRoomForProduct(tx, shop);
    // Left blank on an edit, the code it has is kept.
    const code = await productCode(tx, data.code || current.code, productId);
    return tx.product.update({ where: { id: productId }, data: { ...data, code } });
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
    if (current && current.size === data.size && current.colour === data.colour && current.extra === (data.extra ?? current.extra)) return;
    const twin = await tx.variant.findFirst({
      where: {
        productId,
        id: { not: savedId },
        size: { equals: data.size, mode: "insensitive" },
        colour: { equals: data.colour, mode: "insensitive" },
        extra: { equals: data.extra ?? current?.extra ?? "", mode: "insensitive" },
      },
      select: { id: true },
    });
    if (twin) throw new CatalogueError("This product already has that size and colour", "size");
  }).catch(friendly);
}

/** The whole size and colour table saved at once: all of it, or none. */
export async function saveVariants(shop: Shop, productId: string, rows: unknown) {
  assertId(productId);
  if (!Array.isArray(rows) || !rows.length || rows.length > 300) throw new CatalogueError("Reload the page and try again");
  const changes = rows.map((row) => {
    const { id, ...fields } = (row ?? {}) as Record<string, unknown>;
    assertId(id);
    return { id, ...toVariant(fields) };
  });
  return withStore(shop.id, async (tx) => {
    await lockCatalogue(tx, shop.id);
    // Rows are locked in the same order as at checkout, so the two cannot block each other.
    // They are then written as shown, so an item code can move from one row to another.
    await tx.$queryRaw`SELECT "id" FROM "Variant" WHERE "productId" = ${productId} ORDER BY "id" FOR UPDATE`;
    for (const { id, data, previousStock } of changes) {
      const { count } = await tx.variant.updateMany({
        where: { id, productId, ...(previousStock !== undefined && { stock: Number(previousStock) }) },
        data,
      });
      if (!count) throw new CatalogueError("Stock has changed since you opened this page. Reload and try again.");
    }
    const all = await tx.variant.findMany({ where: { productId }, select: { size: true, colour: true, extra: true } });
    if (new Set(all.map(variantKey)).size !== all.length) throw new CatalogueError("The same size and colour is listed twice", "size");
  }).catch(friendly);
}

/** A hidden copy with the same details, sizes and prices, and no stock or photos. */
export async function duplicateProduct(shop: Shop, productId: string) {
  assertId(productId);
  return withStore(shop.id, async (tx) => {
    await lockCatalogue(tx, shop.id);
    const source = await tx.product.findFirst({ where: { id: productId }, include: { variants: true } });
    if (!source) throw new CatalogueError("Product not found");
    if (source.blockedReason) throw new CatalogueError(heldWords(source.blockedReason));
    await assertRoomForProduct(tx, shop);
    const title = `${source.title} (copy)`.slice(0, 120);
    const slug = await freeSlug((where) => tx.product.findMany({ where, select: { slug: true } }), slugify(title));
    const copy = await tx.product.create({
      data: {
        storeId: shop.id, title, slug, code: await productCode(tx, ""), status: "DRAFT", categoryId: source.categoryId, description: source.description,
        optionName: source.optionName, attributes: source.attributes as Prisma.InputJsonValue, sizeChart: source.sizeChart as Prisma.InputJsonValue,
      },
    });
    // SKUs are unique in a shop, so each gets the next free "-2", "-3" and so on.
    const skus = new Set((await tx.variant.findMany({ select: { sku: true } })).map((v) => v.sku));
    const free = (sku: string) => {
      let n = 2;
      let next = `${sku.slice(0, 54)}-${n}`;
      while (skus.has(next)) next = `${sku.slice(0, 54)}-${++n}`;
      skus.add(next);
      return next;
    };
    await tx.variant.createMany({
      data: source.variants.map(({ id: _, sku, stock: __, productId: ___, ...v }) => ({ ...v, sku: free(sku), stock: 0, productId: copy.id })),
    });
    return copy;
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

/** Gone for good, with its photos and reviews. Past orders keep their own copy of the name and price. */
export async function deleteProduct(shop: Shop, productId: string) {
  assertId(productId);
  const keys = await withStore(shop.id, async (tx) => {
    await lockCatalogue(tx, shop.id);
    const product = await tx.product.findFirst({ where: { id: productId }, select: { images: { select: { key: true } } } });
    if (!product) return []; // already deleted, perhaps by a second tap
    await tx.orderItem.updateMany({ where: { OR: [{ productId }, { variant: { productId } }] }, data: { productId: null, variantId: null } });
    await tx.product.deleteMany({ where: { id: productId } });
    return product.images.map((image) => image.key);
  });
  await deletePhoto(shop.id, ...keys);
}

// ---------- photos ----------

async function store(shop: Shop, bytes: Uint8Array) {
  try {
    return await savePhoto(shop, bytes);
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

/** Photos sent side by side can finish in any order, so the browser may say which place each one takes. Without a place it goes last. */
export async function addProductImage(shop: Shop, productId: string, bytes: Uint8Array, variants: unknown = [], place?: number) {
  assertId(productId);
  if (place !== undefined && !(Number.isInteger(place) && Math.abs(place) <= 1_000_000)) throw new CatalogueError("Reload the page and try again");
  const ticked = parse(photoVariants, variants);
  // Checked before the slow work, and again under the lock.
  await withStore(shop.id, (tx) => assertRoomForPhoto(tx, productId));
  const key = await store(shop, bytes);
  try {
    await withStore(shop.id, async (tx) => {
      await lockCatalogue(tx, shop.id);
      await assertRoomForPhoto(tx, productId);
      const position = place ?? ((await tx.productImage.aggregate({ where: { productId }, _max: { position: true } }))._max.position ?? -1) + 1;
      await tx.productImage.create({ data: { storeId: shop.id, productId, key, variants: ticked, position } });
    });
  } catch (error) {
    await deletePhoto(shop.id, key);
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
  if (key) await deletePhoto(shop.id, key);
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

const photoVariants = z.array(z.string().trim().min(1).max(30)).max(40);

/** Ticks which colours or other choices a photo shows. None ticked means all. */
export async function setImageVariants(shop: Shop, productId: string, imageId: string, variants: unknown) {
  assertId(productId);
  assertId(imageId);
  const value = parse(photoVariants, variants);
  return withStore(shop.id, async (tx) => {
    await tx.productImage.updateMany({ where: { id: imageId, productId }, data: { variants: value } });
  });
}

/** Sets the category's picture, or removes it when `bytes` is null. */
export async function setCategoryImage(shop: Shop, categoryId: string, bytes: Uint8Array | null) {
  assertId(categoryId);
  const find = (tx: Tx) => tx.category.findFirst({ where: { id: categoryId }, select: { imageKey: true } });
  if (!(await withStore(shop.id, find))) throw new CatalogueError("That category no longer exists");
  const imageKey = bytes ? await store(shop, bytes) : "";
  let old: string | undefined;
  try {
    old = await withStore(shop.id, async (tx) => {
      await lockCatalogue(tx, shop.id);
      const current = await find(tx);
      if (!current) throw new CatalogueError("That category no longer exists");
      await tx.category.updateMany({ where: { id: categoryId }, data: { imageKey } });
      return current.imageKey;
    });
  } catch (error) {
    if (imageKey) await deletePhoto(shop.id, imageKey);
    throw error;
  }
  if (old) await deletePhoto(shop.id, old);
}

// ---------- reading ----------

const byPosition = [{ position: "asc" }, { id: "asc" }] satisfies Prisma.ProductImageOrderByWithRelationInput[];

interface ListOptions {
  cursor?: string;
  categorySlug?: string;
  activeOnly?: boolean;
  /** Every word must be found in the name, code, category, colour or SKU. */
  search?: string;
  categoryId?: string;
  status?: string;
  sort?: string;
  size?: string;
  colour?: string;
  maxPricePaise?: number;
  inStock?: boolean;
  /** Only products selling below their MRP. */
  onOffer?: boolean;
  /** Products with a size or colour that is running low, or is sold out. */
  stock?: string;
  /** Only products with a photo. */
  withPhoto?: boolean;
}

export const SORTS = { new: "Newest first", "price-low": "Price: low to high", "price-high": "Price: high to low" } as const;

const orderings = {
  new: [{ createdAt: "desc" }, { id: "desc" }],
  "price-low": [{ minPricePaise: "asc" }, { id: "asc" }],
  "price-high": [{ minPricePaise: "desc" }, { id: "desc" }],
} satisfies Record<keyof typeof SORTS, Prisma.ProductOrderByWithRelationInput[]>;

function matching(word: string, onSale: Prisma.VariantWhereInput): Prisma.ProductWhereInput {
  const contains = { contains: word, mode: "insensitive" as const };
  return {
    OR: [
      { title: contains },
      { code: contains },
      { category: { name: contains } },
      { variants: { some: { ...onSale, OR: [{ sku: contains }, { colour: contains }, { extra: contains }] } } },
    ],
  };
}

/** The product a shopper means when they type its whole code. */
export function findProductByCode(storeId: string, code: string) {
  const wanted = code.trim().toUpperCase().slice(0, 30);
  if (!wanted) return Promise.resolve(null);
  return withStore(storeId, (tx) => tx.product.findFirst({ where: { code: wanted, status: "ACTIVE", variants: { some: { isActive: true } } }, select: { slug: true } }));
}

/** A page at a time, by cursor. With `activeOnly` it is what shoppers may see. */
export async function listProducts(storeId: string, options: ListOptions = {}) {
  const { cursor, categorySlug, activeOnly, search, categoryId, status, sort, size, colour, maxPricePaise, inStock, onOffer, stock, withPhoto } = options;
  const term = search?.trim().slice(0, 60);
  const onSale = activeOnly ? { isActive: true } : {};
  // Size, colour and stock must be true of one and the same combination.
  const wanted: Prisma.VariantWhereInput = {
    ...(size && { size: { equals: size, mode: "insensitive" } }),
    ...(colour && { colour: { equals: colour, mode: "insensitive" } }),
    ...(inStock && { stock: { gt: 0 } }),
  };
  const rows = await withStore(storeId, (tx) =>
    tx.product.findMany({
      where: {
        ...(onOffer && { variants: { some: { ...wanted, ...onSale, mrpPaise: { gt: tx.variant.fields.pricePaise } } } }),
        ...(activeOnly && { status: "ACTIVE" }),
        ...(withPhoto && { images: { some: {} } }),
        ...(categorySlug && { category: { slug: categorySlug } }),
        ...(isId(categoryId) && { categoryId }),
        ...((status === "DRAFT" || status === "ARCHIVED" || status === "ACTIVE") && !activeOnly && { status }),
        AND: [
          ...(term ? term.split(/\s+/).slice(0, 6).map((word) => matching(word, onSale)) : []),
          // With every combination unticked there is nothing to show or buy.
          ...(stock === "low" || stock === "out" ? [{ variants: { some: { isActive: true, stock: stock === "out" ? 0 : { lte: LOW_STOCK } } } }] : []),
          ...(activeOnly ? [{ variants: { some: { isActive: true } } }] : []),
        ],
        ...(!onOffer && Object.keys(wanted).length > 0 && { variants: { some: { ...wanted, ...onSale } } }),
        ...(maxPricePaise && maxPricePaise > 0 && { minPricePaise: { lte: Math.min(maxPricePaise, 2_000_000_000) } }),
      },
      include: {
        variants: { where: onSale, orderBy: { pricePaise: "asc" } },
        category: true,
        images: { orderBy: byPosition, take: 1 },
      },
      orderBy: orderings[sort && Object.hasOwn(orderings, sort) ? (sort as keyof typeof orderings) : "new"],
      take: PAGE_SIZE + 1,
      ...(isId(cursor) && { cursor: { id: cursor }, skip: 1 }),
    }),
  );
  const products = rows.slice(0, PAGE_SIZE);
  return { products, nextCursor: rows.length > PAGE_SIZE ? products.at(-1)!.id : null };
}

/** Particular products, on sale only, in the order asked for. Used for the wishlist. */
export async function listProductsByIds(storeId: string, ids: string[]) {
  const wanted = ids.filter(isId).slice(0, 60);
  if (!wanted.length) return [];
  const rows = await withStore(storeId, (tx) =>
    tx.product.findMany({
      where: { id: { in: wanted }, status: "ACTIVE", variants: { some: { isActive: true } } },
      include: {
        variants: { where: { isActive: true }, orderBy: { pricePaise: "asc" } },
        category: true,
        images: { orderBy: byPosition, take: 1 },
      },
    }),
  );
  return rows.sort((a, b) => wanted.indexOf(a.id) - wanted.indexOf(b.id));
}

/** The sizes and colours on sale, for the shop's filters. */
export async function listFacets(storeId: string) {
  const rows = await withStore(storeId, (tx) =>
    tx.variant.findMany({
      where: { isActive: true, product: { status: "ACTIVE" } },
      distinct: ["size", "colour"],
      select: { size: true, colour: true, colourHex: true },
      take: 500,
    }),
  );
  const sizes = [...new Set(rows.map((r) => r.size).filter(Boolean))];
  const colours = [...new Map(rows.filter((r) => r.colour).map((r) => [r.colour.toLowerCase(), { name: r.colour, hex: r.colourHex }])).values()];
  return { sizes, colours: colours.sort((a, b) => a.name.localeCompare(b.name)) };
}

const detail = {
  variants: { orderBy: [{ colour: "asc" }, { pricePaise: "asc" }, { id: "asc" }] },
  category: true,
  images: { orderBy: byPosition },
} satisfies Prisma.ProductInclude;

export function getProduct(storeId: string, id: string) {
  return withStore(storeId, (tx) => tx.product.findFirst({ where: { id }, include: detail }));
}

export function getActiveProduct(storeId: string, slug: string) {
  return withStore(storeId, (tx) =>
    tx.product.findFirst({
      where: { slug, status: "ACTIVE" },
      include: { ...detail, variants: { ...detail.variants, where: { isActive: true } } },
    }),
  );
}

/** A few products for the search box, while someone types. */
export function suggestProducts(storeId: string, search: string, take = 6) {
  const words = search.trim().slice(0, 60).split(/\s+/).filter(Boolean).slice(0, 6);
  if (!words.length) return Promise.resolve([]);
  const onSale = { isActive: true };
  return withStore(storeId, (tx) =>
    tx.product.findMany({
      where: { status: "ACTIVE", AND: [...words.map((word) => matching(word, onSale)), { variants: { some: onSale } }] },
      select: { slug: true, title: true, code: true, minPricePaise: true, images: { orderBy: byPosition, take: 1, select: { key: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take,
    }));
}

/** Every page a search engine should know about. One sitemap may hold 50,000; the largest plan has 20,000 products. */
export function listProductLinks(storeId: string) {
  return withStore(storeId, (tx) =>
    tx.product.findMany({ where: { status: "ACTIVE", variants: { some: { isActive: true } } }, select: { slug: true, updatedAt: true }, orderBy: { createdAt: "desc" }, take: 49_000 }));
}
