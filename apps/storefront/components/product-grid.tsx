import Link from "next/link";
import { getProductPage } from "@/lib/catalogue";
import { ProductCard } from "./product-card";

interface Props {
  storeId: string;
  categorySlug?: string;
  cursor?: string;
}

export async function ProductGrid({ storeId, categorySlug, cursor }: Props) {
  const { products, nextCursor } = await getProductPage(storeId, categorySlug, cursor);

  if (products.length === 0) {
    return (
      <div className="py-20 text-center">
        <p className="shop-heading text-2xl font-semibold text-[var(--shop-primary)]">New arrivals are coming soon</p>
        <p className="mt-2 text-sm opacity-70">Please visit again.</p>
      </div>
    );
  }
  return (
    <>
      <ul className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
        {products.map((p) => <ProductCard key={p.id} product={p} />)}
      </ul>
      {nextCursor && (
        <p className="mt-10 text-center">
          <Link href={`?cursor=${nextCursor}`} className="shop-button">More products</Link>
        </p>
      )}
    </>
  );
}
