import { bestsellerIds, getActiveProduct, listCategories, listFacets, listProducts, listProductsByIds, listRatings } from "@fashionos/core";
import { cache } from "react";
import type { Filters } from "./filters";
import { ttlCache } from "./ttl-cache";

// Browsing reads are shared between shoppers for a short time. Keys start with the storeId.
// Product pages, carts and checkout always read live stock and prices.
const TTL_MS = 30_000;
// Shorter: a seller who adds a category or product goes straight to the shop to look for it.
// Both the same, so a category does not count a product its page still hides.
const FRESH_MS = 5_000;
const categories = ttlCache<Awaited<ReturnType<typeof listCategories>>>(FRESH_MS);
const pages = ttlCache<Awaited<ReturnType<typeof listProducts>>>(FRESH_MS);
const facets = ttlCache<Awaited<ReturnType<typeof listFacets>>>(TTL_MS);

export const getCategories = cache((storeId: string) => categories(storeId, () => listCategories(storeId, { activeOnly: true })));

export const getFacets = (storeId: string) => facets(storeId, () => listFacets(storeId));

export function getProductPage(storeId: string, categorySlug?: string, filters?: Partial<Filters>) {
  const { search = "", cursor = "", sort = "", size = "", colour = "", max = 0, inStock = false, onOffer = false } = filters ?? {};
  // Cursors come from the address bar, so only id-shaped ones reach the cache or database.
  const page = /^[a-z0-9]{1,40}$/i.test(cursor) ? cursor : undefined;
  const options = { categorySlug, cursor: page, sort, activeOnly: true };
  // Searches and filters are not cached: too many combinations would push browsing pages out.
  if (search || size || colour || max || inStock || onOffer) {
    return listProducts(storeId, { ...options, search, size, colour, inStock, onOffer, maxPricePaise: max * 100 });
  }
  return pages(JSON.stringify([storeId, categorySlug, page, sort]), () => listProducts(storeId, options));
}

/** Products with a photo, for a banner that has to borrow one when the newest products have none. */
export const getPhotographed = (storeId: string, categorySlug?: string, offersOnly = false) =>
  pages(JSON.stringify([storeId, categorySlug, "photo", offersOnly]), () => listProducts(storeId, { categorySlug, activeOnly: true, withPhoto: true, onOffer: offersOnly, inStock: offersOnly }));

const onOffer = ttlCache<boolean>(TTL_MS);

/** Whether the menu should offer an "Offers" link: something discounted and in stock. */
export const hasOffers = (storeId: string) =>
  onOffer(storeId, () => listProducts(storeId, { activeOnly: true, onOffer: true, inStock: true }).then((page) => page.products.length > 0));

const ratings = ttlCache<Awaited<ReturnType<typeof listRatings>>>(TTL_MS);

/** Stars for the product cards. */
export const getRatings = cache((storeId: string) => ratings(storeId, () => listRatings(storeId)));

const best = ttlCache<Awaited<ReturnType<typeof listProductsByIds>>>(TTL_MS);

/** What sells most and can be bought now. Up to four. */
export const getBestsellers = (storeId: string) => best(storeId, async () =>
  (await listProductsByIds(storeId, await bestsellerIds(storeId))).filter((p) => p.variants.some((v) => v.stock > 0)).slice(0, 4));

/** Once per request, however many parts of the page ask. */
export const getProductBySlug = cache(getActiveProduct);
