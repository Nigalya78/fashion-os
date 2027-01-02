import { formatPaise, parseShipping, priceCart, serialiseCart, variantLabel } from "@fashionos/core";
import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckoutDelivery, CheckoutForm, CheckoutTotals } from "@/components/checkout-form";
import { Garment } from "@/components/garment";
import { Photo } from "@/components/photo";
import { readCart } from "@/lib/cart";
import { getShopper, readCoupon, readDetails, readPincode } from "@/lib/shopper";
import { getStore } from "@/lib/store";

export const metadata: Metadata = { title: "Checkout" };

export default async function CheckoutPage({ params }: { params: Promise<{ host: string }> }) {
  const store = await getStore((await params).host);
  const [lines, code] = [await readCart(), await readCoupon()];
  const [cart, shopper] = await Promise.all([priceCart(store.id, store.shipping, lines, code), getShopper(store.id)]);
  // Their account's address first, then what this device remembers.
  const saved: Record<string, string> = { pincode: await readPincode(store.id), ...(shopper && { name: shopper.name, phone: shopper.phone }), ...(await readDetails()), ...(shopper?.address as Record<string, string> | undefined) };
  if (!cart.canCheckout) redirect("/cart");
  const count = cart.items.reduce((sum, item) => sum + item.quantity, 0);
  const list = (
    <ul className="space-y-4 text-sm">
      {cart.items.map((item) => {
        const { title } = item.variant.product;
        const choice = variantLabel(item.variant);
        return (
          <li key={item.variantId} className="flex gap-3">
            <span aria-hidden className="h-16 w-13 flex-none overflow-hidden rounded-md">
              {item.photoKey ? <Photo photoKey={item.photoKey} sizes="52px" className="h-full w-full" /> : <Garment names={[title]} seed={title} className="h-full w-full" />}
            </span>
            <span className="min-w-0 flex-1 break-words">
              <span className="block font-medium">{title}</span>
              <span className="block text-stone-500">{[choice, `Quantity ${item.quantity}`].filter(Boolean).join(" · ")}</span>
            </span>
            <span className="tabular-nums">{formatPaise(item.totalPaise)}</span>
          </li>
        );
      })}
    </ul>
  );

  return (
    <CheckoutDelivery shipping={parseShipping(store.shipping)} subtotalPaise={cart.subtotalPaise} discountPaise={cart.discountPaise} pincode={saved.pincode}>
      <h1 className="shop-heading text-3xl font-semibold">Checkout</h1>
      <ol aria-label="Steps" className="mb-8 mt-3 flex gap-3 text-sm">
        <li><Link href="/cart" className="opacity-75 hover:underline">1. Cart</Link></li>
        <li aria-current="step" className="font-semibold text-[var(--shop-primary)]">2. Delivery details</li>
        <li className="opacity-75">3. Done</li>
      </ol>
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_22rem]">
        <section className="shop-panel text-stone-900">
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">Delivery details</h2>
            {!shopper && <Link href="/account?next=/checkout" className="text-sm font-semibold text-[var(--shop-primary)] underline underline-offset-4">Have an account? Sign in</Link>}
          </div>
          <CheckoutForm checkoutKey={randomUUID()} items={serialiseCart(cart.items.map(({ variantId, quantity }) => ({ variantId, quantity })))} coupon={cart.coupon} saved={saved} signedIn={!!shopper} />
        </section>
        <aside className="shop-panel order-first text-stone-900 lg:order-none lg:sticky lg:top-40">
          <h2 className="mb-4 font-semibold">Order summary</h2>
          {/* Folded on phones, so the address form is close to the top. */}
          <details className="mb-4 border-b border-stone-200 pb-4 lg:hidden">
            <summary className="cursor-pointer py-1 text-sm font-semibold">{count === 1 ? "See the item" : `See all ${count} items`}</summary>
            <div className="mt-4">{list}</div>
          </details>
          <div className="mb-4 max-h-96 overflow-y-auto border-b border-stone-200 pb-4 max-lg:hidden">{list}</div>
          <CheckoutTotals />
          {cart.couponError && <p role="alert" className="mt-3 text-sm text-red-700">Discount not applied: {cart.couponError}</p>}
          <p className="mt-4 rounded-lg bg-[var(--shop-primary)]/10 px-3 py-2 text-sm font-medium">Payment: cash on delivery</p>
          <Link href="/cart" className="mt-2 block py-2 text-center text-sm hover:underline">Edit cart</Link>
        </aside>
      </div>
    </CheckoutDelivery>
  );
}
