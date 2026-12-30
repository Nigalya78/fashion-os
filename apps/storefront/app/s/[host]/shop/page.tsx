import { findProductByCode, rateLimiter } from "@fashionos/core";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ProductListing } from "@/components/product-grid";
import { getCategories } from "@/lib/catalogue";
import { readFilters, type Query } from "@/lib/filters";
import { getStore } from "@/lib/store";

type Props = { params: Promise<{ host: string }>; searchParams: Promise<Query> };

export const metadata: Metadata = { title: "All products" };

// Slows anyone walking through codes.
const allow = rateLimiter(30, 60_000);

export default async function Shop({ params, searchParams }: Props) {
  const store = await getStore((await params).host);
  if (store.status === "PAUSED") return null;
  const filters = readFilters(await searchParams);
  // A whole product code goes straight to that product.
  if (filters.search && !filters.cursor && allow(`${store.id}:${(await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown"}`)) {
    const exact = await findProductByCode(store.id, filters.search);
    if (exact) redirect(`/p/${encodeURIComponent(exact.slug)}`);
  }
  const categories = (await getCategories(store.id)).filter((c) => c._count.products > 0);
  const chip = "flex-none rounded-full border px-4 py-1.5 text-sm font-medium";

  return (
    <>
      <header className="mb-6">
        <p className="shop-eyebrow">{filters.search ? "Search" : filters.onOffer ? "Save more" : "The collection"}</p>
        <h1 className="shop-heading shop-title break-words">{filters.search ? `Results for “${filters.search}”` : filters.onOffer ? "On offer" : "All products"}</h1>
      </header>
      <nav aria-label="Categories" className="mb-6 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
        <Link href="/shop" className={`${chip} ${filters.search ? "border-current/20" : "border-[var(--shop-primary)] bg-[var(--shop-primary)] text-white"}`}>All</Link>
        {categories.map((c) => (
          <Link key={c.id} href={`/c/${c.slug}`} className={`${chip} border-current/20 hover:border-[var(--shop-primary)] hover:text-[var(--shop-primary)]`}>{c.name}</Link>
        ))}
      </nav>
      <ProductListing key={JSON.stringify(filters)} storeId={store.id} filters={filters} path="/shop" />
    </>
  );
}
