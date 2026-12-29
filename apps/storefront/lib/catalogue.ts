import { getActiveProduct, listCategories, listProducts } from "@fashionos/core";
import { cache } from "react";
import { ttlCache } from "./ttl-cache";

// Browsing reads are shared between shoppers for a short time. Keys start with the storeId.
// Product pages, carts and checkout always read live stock and prices.
const TTL_MS = 30_000;
const categories = ttlCache<Awaited<ReturnType<typeof listCategories>>>(TTL_MS);
const pages = ttlCache<Awaited<ReturnType<typeof listProducts>>>(TTL_MS);

export const getCategories = cache((storeId: string) => categories(storeId, () => listCategories(storeId, { activeOnly: true })));

export function getProductPage(storeId: string, categorySlug?: string, cursor?: string, search?: string) {
  // Cursors come from the address bar, so only id-shaped ones reach the cache or database.
  const page = cursor && /^[a-z0-9]{1,40}$/i.test(cursor) ? cursor : undefined;
  // Searches are not cached: any text could be typed, which would push browsing pages out.
  if (search) return listProducts(storeId, { search, cursor: page, activeOnly: true });
  return pages(JSON.stringify([storeId, categorySlug, page]), () =>
    listProducts(storeId, { categorySlug, cursor: page, activeOnly: true }));
}

/** Once per request, however many parts of the page ask. */
export const getProductBySlug = cache(getActiveProduct);
