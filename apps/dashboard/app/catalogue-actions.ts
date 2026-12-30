"use server";

import {
  addVariants, CatalogueError, createCategory, createProduct, deleteCategory, deleteVariant,
  moveCategory, requireShop, updateCategory, updateProduct, type Shop,
  addProductImage, duplicateProduct, listCategories, makeMainImage, saveVariants, rateLimiter, removeProductImage, setCategoryImage, setImageVariants,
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

export async function createCategoryAction(storeSlug: string, _: FormState, form: FormData) {
  return run(storeSlug, (shop) => createCategory(shop, form.get("name"), categoryDetails(form)));
}

export async function updateCategoryAction(storeSlug: string, categoryId: string, _: FormState, form: FormData) {
  return run(storeSlug, (shop) => updateCategory(shop, categoryId, form.get("name"), categoryDetails(form)));
}

export async function moveCategoryAction(storeSlug: string, categoryId: string, direction: "up" | "down") {
  return run(storeSlug, (shop) => moveCategory(shop, categoryId, direction === "up" ? "up" : "down"));
}

export async function deleteCategoryAction(storeSlug: string, categoryId: string) {
  return run(storeSlug, (shop) => deleteCategory(shop, categoryId));
}

/** "+ New category" on the product form: reuse one with that name, or make it. */
async function newCategory(shop: Shop, name: string) {
  const found = (await listCategories(shop.id)).find((c) => c.name.toLowerCase() === name.trim().toLowerCase());
  return found ? { id: found.id, made: false } : { id: (await createCategory(shop, name)).id, made: true };
}

/** Returns the new id, so the browser can send the photos before opening the product. */
export async function createProductAction(storeSlug: string, form: FormData): Promise<FormState & { id?: string }> {
  let id = "";
  const result = await run(storeSlug, async (shop) => {
    const data = fields(form);
    const variants = variantRows(form);
    const category = data.categoryId === "new" ? await newCategory(shop, String(data.newCategory ?? "")) : null;
    try {
      id = (await createProduct(shop, category ? { ...data, categoryId: category.id } : data, variants)).id;
    } catch (error) {
      if (category?.made) await deleteCategory(shop, category.id);
      throw error;
    }
  });
  return result.error ? result : { ...result, id };
}

export async function updateProductAction(storeSlug: string, productId: string, _: FormState, form: FormData) {
  return run(storeSlug, async (shop) => {
    const data = fields(form);
    const category = data.categoryId === "new" ? await newCategory(shop, String(data.newCategory ?? "")) : null;
    await updateProduct(shop, productId, category ? { ...data, categoryId: category.id } : data);
  });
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
