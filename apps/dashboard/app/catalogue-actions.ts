"use server";

import {
  addVariants, CatalogueError, createCategory, createProduct, deleteCategory, deleteVariant,
  moveCategory, requireShop, saveVariant, updateCategory, updateProduct, type Shop,
} from "@fashionos/core";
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

export async function createProductAction(storeSlug: string, _: FormState, form: FormData) {
  let id = "";
  const result = await run(storeSlug, async (shop) => {
    id = (await createProduct(shop, fields(form), variantRows(form))).id;
  });
  if (result.error) return result;
  redirect(`/${storeSlug}/products/${id}`);
}

export async function updateProductAction(storeSlug: string, productId: string, _: FormState, form: FormData) {
  return run(storeSlug, (shop) => updateProduct(shop, productId, fields(form)));
}

export async function saveVariantAction(
  storeSlug: string, productId: string, variantId: string | null, _: FormState, form: FormData,
) {
  return run(storeSlug, (shop) => saveVariant(shop, productId, fields(form), variantId ?? undefined));
}

export async function addVariantsAction(storeSlug: string, productId: string, _: FormState, form: FormData) {
  return run(storeSlug, (shop) => addVariants(shop, productId, variantRows(form)));
}

export async function deleteVariantAction(storeSlug: string, productId: string, variantId: string) {
  return run(storeSlug, (shop) => deleteVariant(shop, productId, variantId));
}
