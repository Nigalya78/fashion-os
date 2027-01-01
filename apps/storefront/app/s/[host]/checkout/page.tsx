import { formatPaise, priceCart, serialiseCart } from "@fashionos/core";
import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckoutForm } from "@/components/checkout-form";
import { Totals } from "@/components/totals";
import { readCart } from "@/lib/cart";
import { getShopper, readCoupon, readDetails } from "@/lib/shopper";
import { getStore } from "@/lib/store";

export const metadata: Metadata = { title: "Checkout" };

export default async function CheckoutPage({ params }: { params: Promise<{ host: string }> }) {
  const store = await getStore((await params).host);
  const cart = await priceCart(store.id, store.shipping, await readCart(), await readCoupon());
  const shopper = await getShopper(store.id);
  // Their account's address first, then what this device remembers.
  const saved = { ...(shopper && { name: shopper.name, phone: shopper.phone }), ...(await readDetails()), ...(shopper?.address as Record<string, string> | undefined) };
  if (!cart.canCheckout) redirect("/cart");

  return (
    <>
      <h1 className="shop-heading text-3xl font-semibold">Checkout</h1>
      <ol aria-label="Steps" className="mb-8 mt-3 flex gap-3 text-sm">
        <li><Link href="/cart" className="opacity-60 hover:underline">1. Cart</Link></li>
        <li aria-current="step" className="font-semibold text-[var(--shop-primary)]">2. Delivery details</li>
        <li className="opacity-60">3. Done</li>
      </ol>
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_22rem]">
        <section className="shop-panel text-stone-900">
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">Delivery details</h2>
            {!shopper && <Link href="/account?next=/checkout" className="text-sm font-semibold text-[var(--shop-primary)] underline underline-offset-4">Have an account? Sign in</Link>}
          </div>
          <CheckoutForm checkoutKey={randomUUID()} items={serialiseCart(cart.items.map(({ variantId, quantity }) => ({ variantId, quantity })))} total={cart.totalPaise} label={formatPaise(cart.totalPaise)} coupon={cart.coupon} saved={saved} signedIn={!!shopper} />
        </section>
        <aside className="shop-panel order-first text-stone-900 lg:order-none lg:sticky lg:top-40">
          <h2 className="mb-4 font-semibold">Order summary</h2>
          <ul className="mb-4 space-y-3 border-b border-stone-200 pb-4 text-sm">
            {cart.items.map((item) => (
              <li key={item.variantId} className="flex justify-between gap-3">
                <span>{item.variant.product.title} × {item.quantity}</span>
                <span className="tabular-nums">{formatPaise(item.totalPaise)}</span>
              </li>
            ))}
          </ul>
          <Totals {...cart} />
          {cart.couponError && <p role="alert" className="mt-3 text-sm text-red-700">Discount not applied: {cart.couponError}</p>}
          <p className="mt-4 rounded-lg bg-[var(--shop-primary)]/10 px-3 py-2 text-sm font-medium">Payment: cash on delivery</p>
          <Link href="/cart" className="mt-3 block text-center text-sm hover:underline">Edit cart</Link>
        </aside>
      </div>
    </>
  );
}
