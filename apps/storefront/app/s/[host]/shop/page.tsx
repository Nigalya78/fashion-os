import type { Metadata } from "next";
import Link from "next/link";
import { ProductListing } from "@/components/product-grid";
import { getCategories } from "@/lib/catalogue";
import { readFilters, type Query } from "@/lib/filters";
import { getStore } from "@/lib/store";

type Props = { params: Promise<{ host: string }>; searchParams: Promise<Query> };

export const metadata: Metadata = { title: "All products" };

export default async function Shop({ params, searchParams }: Props) {
  const store = await getStore((await params).host);
  if (store.status === "PAUSED") return null;
  const filters = readFilters(await searchParams);
  const categories = await getCategories(store.id);
  const chip = "flex-none rounded-full border px-4 py-1.5 text-sm font-medium";

  return (
    <>
      <header className="mb-6">
        <p className="shop-eyebrow">{filters.search ? "Search" : "The collection"}</p>
        <h1 className="shop-heading shop-title break-words">{filters.search ? `Results for “${filters.search}”` : "All products"}</h1>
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
