import { listProductsByIds } from "@fashionos/core";
import type { Metadata } from "next";
import Link from "next/link";
import { ProductList } from "@/components/product-grid";
import { readWishlist } from "@/lib/shopper";
import { getStore } from "@/lib/store";

export const metadata: Metadata = { title: "Wishlist" };

export default async function Wishlist({ params }: { params: Promise<{ host: string }> }) {
  const store = await getStore((await params).host);
  if (store.status === "PAUSED") return null;
  const products = await listProductsByIds(store.id, await readWishlist());
  return (
    <>
      <h1 className="shop-heading mb-8 text-3xl font-semibold">Your wishlist</h1>
      {products.length ? <ProductList products={products} /> : (
        <div className="py-16 text-center">
          <p className="opacity-70">Tap the heart on anything you like and it will be kept here.</p>
          <Link href="/shop" className="shop-button mt-8">Browse the shop</Link>
        </div>
      )}
    </>
  );
}
