import { rateLimiter } from "@fashionos/core";
import { headers } from "next/headers";
import Link from "next/link";
import { getFacets, getProductPage, getRatings } from "@/lib/catalogue";
import { filterQuery, type Filters } from "@/lib/filters";
import { readWishlist } from "@/lib/shopper";
import { FilterPanel } from "./filter-panel";
import { ProductCard } from "./product-card";

export async function ProductList({ products, teaser }: { products: Awaited<ReturnType<typeof getProductPage>>["products"]; /** A few of many: three in a row leave no single one below. */ teaser?: boolean }) {
  const storeId = products[0]?.storeId;
  const [wishlist, ratings] = await Promise.all(storeId ? [readWishlist(storeId), getRatings(storeId)] : [[], null]);
  const saved = new Set(wishlist);
  return (
    <ul className={`grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6 ${teaser ? "md:max-lg:[&>li:last-child:nth-child(3n+1):not(:first-child)]:hidden" : ""}`}>
      {products.map((p) => <ProductCard key={p.id} product={p} saved={saved.has(p.id)} rating={ratings?.get(p.id)} />)}
    </ul>
  );
}

// Each new search or filter reads the database, so one address gets a fair share.
const allow = rateLimiter(60, 60_000);

/** The sort and filter button with the products under it. */
export async function ProductListing({ storeId, categorySlug, filters, path }: {
  storeId: string; categorySlug?: string; filters: Filters; path: string;
}) {
  const narrowed = !!(filters.search || filters.size || filters.colour || filters.max || filters.inStock || filters.onOffer);
  if (narrowed) {
    const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!allow(`${storeId}:${ip}`)) return <p role="alert" className="py-20 text-center">Too many searches. Please wait a minute and try again.</p>;
  }
  const [{ products, nextCursor }, { sizes, colours }] = await Promise.all([getProductPage(storeId, categorySlug, filters), getFacets(storeId)]);
  const next = filterQuery(filters);
  if (nextCursor) next.set("cursor", nextCursor);

  return (
    <>
      {(narrowed || products.length > 0) && <FilterPanel filters={filters} path={path} sizes={sizes} colours={colours} />}

      {products.length === 0 ? (
        <div className="py-20 text-center">
          <p className="shop-heading text-2xl font-semibold text-[var(--shop-primary)]">{filters.cursor ? "That was everything" : narrowed ? "Nothing matched" : "New arrivals are coming soon"}</p>
          <p className="mt-2 text-sm opacity-70">{filters.cursor ? "There are no more products after the last page." : narrowed ? "Try removing a filter or using a shorter word." : "Please visit again."}</p>
          {(narrowed || filters.cursor) && <Link href={path} className="shop-button mt-6">See everything</Link>}
        </div>
      ) : <ProductList products={products} />}
      {nextCursor && (
        <p className="mt-10 text-center">
          <Link href={`${path}?${next}`} className="shop-button">More products</Link>
        </p>
      )}
    </>
  );
}
