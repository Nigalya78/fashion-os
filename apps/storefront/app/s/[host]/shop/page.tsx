import { findProductByCode, rateLimiter } from "@fashionos/core";
import { parseTheme } from "@fashionos/themes";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { GridSkeleton } from "@/components/grid-skeleton";
import { CategoryChips, ListingHeader } from "@/components/listing-header";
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
  const offers = filters.onOffer && !filters.search;

  return (
    <>
      <ListingHeader template={parseTheme(store.theme).style} eyebrow={filters.search ? "Search" : offers ? "Save more" : "The collection"}
        title={filters.search ? `Results for “${filters.search}”` : offers ? "On offer" : "All products"} />
      <CategoryChips categories={categories} active={filters.search || offers ? undefined : ""} />
      <Suspense key={JSON.stringify(filters)} fallback={<GridSkeleton />}>
        <ProductListing storeId={store.id} filters={filters} path="/shop" />
      </Suspense>
    </>
  );
}
