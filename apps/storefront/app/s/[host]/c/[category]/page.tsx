import { parseTheme } from "@fashionos/themes";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { GridSkeleton } from "@/components/grid-skeleton";
import { CategoryChips, ListingHeader } from "@/components/listing-header";
import { ProductListing } from "@/components/product-grid";
import { getCategories } from "@/lib/catalogue";
import { readFilters, type Query } from "@/lib/filters";
import { getStore } from "@/lib/store";

type Props = { params: Promise<{ host: string; category: string }>; searchParams: Promise<Query> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { host, category } = await params;
  const store = await getStore(host);
  const found = (await getCategories(store.id)).find((c) => c.slug === decodeURIComponent(category));
  return { title: found?.name, description: found?.description || undefined, ...(found && { alternates: { canonical: `/c/${found.slug}` } }) };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { host, category } = await params;
  const store = await getStore(host);
  const slug = decodeURIComponent(category);
  const categories = await getCategories(store.id);
  const found = categories.find((c) => c.slug === slug);
  if (!found) notFound();
  const filters = readFilters(await searchParams);
  return (
    <>
      <ListingHeader template={parseTheme(store.theme).style} eyebrow="Collection" title={found.name}
        text={found.description} count={found._count.products} imageKey={found.imageKey} />
      <CategoryChips categories={categories.filter((c) => c._count.products > 0)} active={found.slug} />
      {/* The page is found or not before this point, so a missing category still answers 404. */}
      <Suspense key={JSON.stringify(filters)} fallback={<GridSkeleton />}>
        <ProductListing storeId={store.id} categorySlug={slug} filters={{ ...filters, search: "" }} path={`/c/${found.slug}`} />
      </Suspense>
    </>
  );
}
