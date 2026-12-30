import { SORTS } from "@fashionos/core";
import { rateLimiter } from "@fashionos/core";
import { headers } from "next/headers";
import Link from "next/link";
import { getFacets, getProductPage } from "@/lib/catalogue";
import { filterQuery, type Filters } from "@/lib/filters";
import { readWishlist } from "@/lib/shopper";
import { ProductCard } from "./product-card";

export async function ProductList({ products }: { products: Awaited<ReturnType<typeof getProductPage>>["products"] }) {
  const saved = new Set(await readWishlist());
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6">
      {products.map((p) => <ProductCard key={p.id} product={p} saved={saved.has(p.id)} />)}
    </ul>
  );
}

// Each new search or filter reads the database, so one address gets a fair share.
const allow = rateLimiter(60, 60_000);
const control = "rounded-full border border-current/20 bg-white px-4 py-2 text-sm text-stone-900";

/** The sort and filter bar with the products under it. A plain form, so no script is needed. */
export async function ProductListing({ storeId, categorySlug, filters, path }: {
  storeId: string; categorySlug?: string; filters: Filters; path: string;
}) {
  const narrowed = !!(filters.search || filters.size || filters.colour || filters.max || filters.inStock || filters.onOffer);
  if (narrowed) {
    const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!allow(`${storeId}:${ip}`)) return <p role="alert" className="py-20 text-center">Too many searches. Please wait a minute and try again.</p>;
  }
  const [{ products, nextCursor }, { sizes, colours }] = await Promise.all([getProductPage(storeId, categorySlug, filters), getFacets(storeId)]);
  const chosen = [filters.size, filters.colour, filters.max, filters.inStock, filters.onOffer].filter(Boolean).length;
  const clear = filters.search ? `${path}?q=${encodeURIComponent(filters.search)}` : path;
  const next = filterQuery(filters);
  if (nextCursor) next.set("cursor", nextCursor);

  return (
    <>
      <details className="mb-6" open={chosen > 0 || !!filters.sort}>
        <summary className={`${control} inline-block cursor-pointer font-semibold`}>Sort and filter{chosen > 0 && ` (${chosen})`}</summary>
        <form action={path} className="mt-3 flex flex-wrap items-center gap-2">
          {filters.search && <input type="hidden" name="q" value={filters.search} />}
          <select name="sort" defaultValue={filters.sort || "new"} aria-label="Sort by" className={control}>
            {Object.entries(SORTS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          {sizes.length > 0 && (
            <select name="size" defaultValue={filters.size} aria-label="Size" className={control}>
              <option value="">Any size</option>
              {sizes.map((s) => <option key={s}>{s}</option>)}
            </select>
          )}
          {colours.length > 0 && (
            <select name="colour" defaultValue={filters.colour} aria-label="Colour" className={control}>
              <option value="">Any colour</option>
              {colours.map((c) => <option key={c.name}>{c.name}</option>)}
            </select>
          )}
          <input name="max" type="number" min={1} defaultValue={filters.max || ""} placeholder="Under ₹" aria-label="Highest price in rupees" className={`${control} w-32`} />
          <label className={`${control} flex items-center gap-2`}>
            <input type="checkbox" name="stock" value="1" defaultChecked={filters.inStock} className="accent-[var(--shop-primary)]" /> In stock
          </label>
          <label className={`${control} flex items-center gap-2`}>
            <input type="checkbox" name="offer" value="1" defaultChecked={filters.onOffer} className="accent-[var(--shop-primary)]" /> On offer
          </label>
          <button className="shop-button !py-2 !text-sm">Apply</button>
          {(chosen > 0 || filters.sort) && <Link href={clear} className="py-2 text-sm underline">Clear</Link>}
        </form>
      </details>

      {products.length === 0 ? (
        <div className="py-20 text-center">
          <p className="shop-heading text-2xl font-semibold text-[var(--shop-primary)]">{narrowed ? "Nothing matched" : "New arrivals are coming soon"}</p>
          <p className="mt-2 text-sm opacity-70">{narrowed ? "Try removing a filter or using a shorter word." : "Please visit again."}</p>
          {narrowed && <Link href={path} className="shop-button mt-6">See everything</Link>}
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
