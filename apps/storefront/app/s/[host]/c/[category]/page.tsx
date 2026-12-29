import { notFound } from "next/navigation";
import { ProductGrid } from "@/components/product-grid";
import { getCategories } from "@/lib/catalogue";
import { getStore } from "@/lib/store";

type Props = { params: Promise<{ host: string; category: string }>; searchParams: Promise<{ cursor?: string }> };

export default async function CategoryPage({ params, searchParams }: Props) {
  const { host, category } = await params;
  const store = await getStore(host);
  const slug = decodeURIComponent(category);
  const found = (await getCategories(store.id)).find((c) => c.slug === slug);
  if (!found) notFound();
  return (
    <>
      <h1 className="shop-heading mb-10 text-center text-3xl font-semibold text-[var(--shop-primary)] sm:text-4xl">{found.name}</h1>
      <ProductGrid storeId={store.id} categorySlug={slug} cursor={(await searchParams).cursor} />
    </>
  );
}
