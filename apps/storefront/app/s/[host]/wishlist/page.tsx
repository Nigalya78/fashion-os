import { listProductsByIds } from "@fashionos/core";
import type { Metadata } from "next";
import Link from "next/link";
import { ProductList } from "@/components/product-grid";
import { getShopper, readWishlist } from "@/lib/shopper";
import { getStore } from "@/lib/store";

export const metadata: Metadata = { title: "Wishlist" };

export default async function Wishlist({ params }: { params: Promise<{ host: string }> }) {
  const store = await getStore((await params).host);
  if (store.status === "PAUSED") return null;
  const [saved, shopper] = await Promise.all([readWishlist(store.id), getShopper(store.id)]);
  const products = await listProductsByIds(store.id, saved);
  // Kept, not deleted: the shop may put them back on sale.
  const hidden = saved.length - products.length;
  return (
    <>
      <h1 className="shop-heading text-3xl font-semibold">Your wishlist</h1>
      <p className="mb-8 mt-2 text-sm opacity-75">
        {shopper ? "Saved to your account, so it is here on every device you sign in on." : <>Kept in this browser. <Link href="/account" className="font-semibold text-[var(--shop-primary)] underline">Sign in</Link> to see it on all your devices.</>}
      </p>
      {hidden > 0 && <p className="mb-6 text-sm opacity-70">{hidden === 1 ? "1 saved item is" : `${hidden} saved items are`} not on sale right now.</p>}
      {products.length ? <ProductList products={products} /> : (
        <div className="py-16 text-center">
          <p className="opacity-70">Tap the heart on anything you like and it will be kept here.</p>
          <Link href="/shop" className="shop-button mt-8">Browse the shop</Link>
        </div>
      )}
    </>
  );
}
