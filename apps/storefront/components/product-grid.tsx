import Link from "next/link";
import { getProductPage } from "@/lib/catalogue";
import { ProductCard } from "./product-card";

interface Props {
  storeId: string;
  categorySlug?: string;
  cursor?: string;
  search?: string;
}

export function ProductList({ products }: { products: Awaited<ReturnType<typeof getProductPage>>["products"] }) {
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6">
      {products.map((p) => <ProductCard key={p.id} product={p} />)}
    </ul>
  );
}

export async function ProductGrid({ storeId, categorySlug, cursor, search }: Props) {
  const { products, nextCursor } = await getProductPage(storeId, categorySlug, cursor, search);

  if (products.length === 0) {
    return (
      <div className="py-20 text-center">
        <p className="shop-heading text-2xl font-semibold text-[var(--shop-primary)]">{search ? "Nothing matched your search" : "New arrivals are coming soon"}</p>
        <p className="mt-2 text-sm opacity-70">{search ? "Try a shorter or different word." : "Please visit again."}</p>
      </div>
    );
  }
  const next = new URLSearchParams({ ...(search && { q: search }), ...(nextCursor && { cursor: nextCursor }) });
  return (
    <>
      <ProductList products={products} />
      {nextCursor && (
        <p className="mt-10 text-center">
          <Link href={`?${next}`} className="shop-button">More products</Link>
        </p>
      )}
    </>
  );
}
