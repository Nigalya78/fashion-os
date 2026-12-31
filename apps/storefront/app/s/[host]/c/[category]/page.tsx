import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductListing } from "@/components/product-grid";
import { getCategories } from "@/lib/catalogue";
import { readFilters, type Query } from "@/lib/filters";
import { getStore } from "@/lib/store";

type Props = { params: Promise<{ host: string; category: string }>; searchParams: Promise<Query> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { host, category } = await params;
  const store = await getStore(host);
  const found = (await getCategories(store.id)).find((c) => c.slug === decodeURIComponent(category));
  return { title: found?.name, description: found?.description || undefined };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { host, category } = await params;
  const store = await getStore(host);
  const slug = decodeURIComponent(category);
  const found = (await getCategories(store.id)).find((c) => c.slug === slug);
  if (!found) notFound();
  const filters = readFilters(await searchParams);
  return (
    <>
      <header className="shop-band -mt-8 mb-8 bg-gradient-to-br from-[var(--shop-primary)]/10 via-white to-[var(--shop-primary)]/15 py-10 text-center sm:-mt-12 sm:py-14">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--shop-primary)]">Collection</p>
        <h1 className="shop-heading mt-3 text-4xl font-bold text-stone-900">{found.name}</h1>
        {found.description && <p className="mx-auto mt-3 max-w-xl px-4 text-stone-600">{found.description}</p>}
        <p className="mt-2 text-sm text-stone-500">{found._count.products} {found._count.products === 1 ? "piece" : "pieces"}</p>
      </header>
      <ProductListing key={JSON.stringify(filters)} storeId={store.id} categorySlug={slug} filters={{ ...filters, search: "" }} path={`/c/${found.slug}`} />
    </>
  );
}
