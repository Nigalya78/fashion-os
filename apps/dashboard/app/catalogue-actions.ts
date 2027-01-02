"use server";

import {
  addVariants, CatalogueError, checkImport, importProducts, type ImportCheck, createCategory, createProduct, deleteCategory, deleteProduct, deleteVariant,
  moveCategory, requireShop, updateCategory, updateProduct, type Shop,
  addProductImage, duplicateProduct, makeMainImage, saveVariants, rateLimiter, removeProductImage, setCategoryImage, setImageVariants,
} from "@fashionos/core";
import { MAX_UPLOAD_BYTES } from "@fashionos/core/media";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";

export type FormState = { error?: string; field?: string; saved?: boolean };

// Every action re-checks the session and membership; the slug only says which shop to check.
async function run(storeSlug: string, work: (shop: Shop) => Promise<unknown>): Promise<FormState> {
  const user = await requireUser();
  try {
    await work(await requireShop(user.id, storeSlug));
  } catch (error) {
    if (error instanceof CatalogueError) return { error: error.message, field: error.field };
    throw error;
  }
  revalidatePath(`/${storeSlug}`, "layout");
  return { saved: true };
}

const uploads = rateLimiter(60, 10 * 60_000);

/** The posted photo, within the size and rate limits. */
async function photo(shop: Shop, form: FormData): Promise<Uint8Array> {
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) throw new CatalogueError("Choose a photo", "file");
  if (file.size > MAX_UPLOAD_BYTES) throw new CatalogueError("Use a photo under 4 MB", "file");
  if (!uploads(shop.id)) throw new CatalogueError("That is a lot of photos at once. Wait a few minutes.");
  return new Uint8Array(await file.arrayBuffer());
}

export async function uploadProductImageAction(storeSlug: string, productId: string, form: FormData) {
  return run(storeSlug, async (shop) => addProductImage(shop, productId, await photo(shop, form), form.getAll("variants").map(String)));
}

export async function removeProductImageAction(storeSlug: string, productId: string, imageId: string) {
  return run(storeSlug, (shop) => removeProductImage(shop, productId, imageId));
}

export async function mainProductImageAction(storeSlug: string, productId: string, imageId: string) {
  return run(storeSlug, (shop) => makeMainImage(shop, productId, imageId));
}

export async function productImageVariantsAction(storeSlug: string, productId: string, imageId: string, variants: string[]) {
  return run(storeSlug, (shop) => setImageVariants(shop, productId, imageId, variants));
}

export async function uploadCategoryImageAction(storeSlug: string, categoryId: string, form: FormData) {
  return run(storeSlug, async (shop) => setCategoryImage(shop, categoryId, await photo(shop, form)));
}

export async function removeCategoryImageAction(storeSlug: string, categoryId: string) {
  return run(storeSlug, (shop) => setCategoryImage(shop, categoryId, null));
}

const fields = (form: FormData) => Object.fromEntries(form);

const categoryDetails = (form: FormData) => ({ description: form.get("description") ?? "", isVisible: form.get("isVisible") === "on" });

/** The rows the size and colour builder sends. */
function variantRows(form: FormData): unknown {
  try {
    return JSON.parse(String(form.get("variants")));
  } catch {
    throw new CatalogueError("Reload the page and try again");
  }
}

/** Returns the new id, so the browser can send the picture after it. */
export async function createCategoryAction(storeSlug: string, form: FormData): Promise<FormState & { id?: string }> {
  let id = "";
  const result = await run(storeSlug, async (shop) => {
    id = (await createCategory(shop, form.get("name"), categoryDetails(form))).id;
  });
  return { ...result, id };
}

export async function updateCategoryAction(storeSlug: string, categoryId: string, form: FormData) {
  return run(storeSlug, (shop) => updateCategory(shop, categoryId, form.get("name"), categoryDetails(form)));
}

export async function moveCategoryAction(storeSlug: string, categoryId: string, direction: "up" | "down") {
  return run(storeSlug, (shop) => moveCategory(shop, categoryId, direction === "up" ? "up" : "down"));
}

export async function deleteCategoryAction(storeSlug: string, categoryId: string) {
  return run(storeSlug, (shop) => deleteCategory(shop, categoryId));
}

const imports = rateLimiter(40, 10 * 60_000);
const importText = (shop: Shop, text: unknown) => {
  if (!imports(shop.id)) throw new CatalogueError("That is a lot of files at once. Wait a few minutes.");
  return typeof text === "string" ? text : "";
};

/** Only reads, so the other pages stay as they are. */
export async function checkImportAction(storeSlug: string, text: string): Promise<{ error?: string; check?: ImportCheck }> {
  const user = await requireUser();
  try {
    const shop = await requireShop(user.id, storeSlug);
    return { check: await checkImport(shop, importText(shop, text)) };
  } catch (error) {
    if (error instanceof CatalogueError) return { error: error.message };
    throw error;
  }
}

export async function importProductsAction(storeSlug: string, text: string, onSale: boolean): Promise<FormState & { added?: number }> {
  let added: number | undefined;
  const result = await run(storeSlug, async (shop) => {
    added = await importProducts(shop, importText(shop, text), onSale === true);
  });
  return { ...result, added };
}

/** Returns the new id, so the browser can send the photos before opening the product. */
export async function createProductAction(storeSlug: string, form: FormData): Promise<FormState & { id?: string }> {
  let id = "";
  const result = await run(storeSlug, async (shop) => {
    id = (await createProduct(shop, fields(form), variantRows(form))).id;
  });
  return result.error ? result : { ...result, id };
}

export async function updateProductAction(storeSlug: string, productId: string, _: FormState, form: FormData) {
  return run(storeSlug, (shop) => updateProduct(shop, productId, fields(form)));
}

export async function saveVariantsAction(storeSlug: string, productId: string, rows: unknown) {
  return run(storeSlug, (shop) => saveVariants(shop, productId, rows));
}

export async function addVariantsAction(storeSlug: string, productId: string, _: FormState, form: FormData) {
  return run(storeSlug, (shop) => addVariants(shop, productId, variantRows(form), form.get("optionName") ?? ""));
}

export async function deleteVariantAction(storeSlug: string, productId: string, variantId: string) {
  return run(storeSlug, (shop) => deleteVariant(shop, productId, variantId));
}

export async function duplicateProductAction(storeSlug: string, productId: string) {
  let id = "";
  const result = await run(storeSlug, async (shop) => {
    id = (await duplicateProduct(shop, productId)).id;
  });
  if (result.error) return result;
  redirect(`/${storeSlug}/products/${id}?copied=1`);
}

export async function deleteProductAction(storeSlug: string, productId: string, from: "list" | "product") {
  const result = await run(storeSlug, (shop) => deleteProduct(shop, productId));
  // Its own page is gone, so there is nothing to stay on.
  if (result.saved && from === "product") redirect(`/${storeSlug}/products`);
  return result;
}
