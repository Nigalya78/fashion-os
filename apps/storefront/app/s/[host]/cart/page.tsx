import { formatPaise, MAX_QUANTITY, parseShipping, priceCart, variantLabel } from "@fashionos/core";
import { BagIcon } from "@fashionos/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { Garment } from "@/components/garment";
import { Photo } from "@/components/photo";
import { TidyCart } from "@/components/tidy-cart";
import { PincodeCheck } from "@/components/pincode-check";
import { Totals } from "@/components/totals";
import { readCart } from "@/lib/cart";
import { readCoupon, readPincode } from "@/lib/shopper";
import { getStore } from "@/lib/store";

// Fixed messages: the address bar only chooses one.
const notices: Record<string, string> = {
  quantity: `Choose a quantity from 1 to ${MAX_QUANTITY}.`,
  unavailable: "That item is no longer available.",
  stock: "We added as many as we can: that is all the stock, or the most per item.",
  full: "Your cart is full. Remove something to add more.",
  gone: "Something in your cart is no longer sold, so we removed it.",
};

type Props = { params: Promise<{ host: string }>; searchParams: Promise<{ notice?: string }> };

export const metadata: Metadata = { title: "Cart" };

export default async function CartPage({ params, searchParams }: Props) {
  const store = await getStore((await params).host);
  const code = await readCoupon();
  const lines = await readCart();
  const pincode = await readPincode(store.id);
  const cart = await priceCart(store.id, store.shipping, lines, code, pincode);
  const gone = lines.filter((l) => !cart.items.some((i) => i.variantId === l.variantId)).map((l) => l.variantId);
  const tidy = gone.length > 0 && <TidyCart gone={gone} />;
  const key = (await searchParams).notice ?? "";
  const notice = Object.hasOwn(notices, key) && (
    <p role="alert" className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{notices[key]}</p>
  );

  if (!cart.items.length) {
    return (
      <div className="flex flex-col items-center py-20 text-center">
        <BagIcon className="h-12 w-12 text-[var(--shop-primary)]" />
        <h1 className="shop-heading mt-5 text-3xl font-semibold">Your cart is empty</h1>
        <p className="mt-2 opacity-70">Find something you love.</p>
        {tidy}
        {notice && <div className="mt-6">{notice}</div>}
        <Link href="/shop" className="shop-button mt-8">See products</Link>
      </div>
    );
  }
  const shipping = parseShipping(store.shipping);
  const short = cart.shortPaise;
  const step = "flex h-9 w-9 items-center justify-center text-lg disabled:opacity-30";

  return (
    <>
      <h1 className="shop-heading mb-8 text-3xl font-semibold">Your cart</h1>
      {tidy}
      {notice}
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_22rem]">
        <ul className="shop-panel divide-y divide-stone-200 !py-0 text-stone-900">
          {cart.items.map((item) => {
            const change = (quantity: number, label: string, text: string, disabled = false) => (
              <form action="/cart/update" method="post">
                <input type="hidden" name="variantId" value={item.variantId} />
                <input type="hidden" name="quantity" value={quantity} />
                <button aria-label={label} disabled={disabled} className={step}>{text}</button>
              </form>
            );
            const name = item.variant.product.title;
            return (
              <li key={item.variantId} className="flex gap-4 py-5">
                <Link href={`/p/${item.variant.product.slug}`} tabIndex={-1} aria-hidden className="h-28 w-22 flex-none overflow-hidden rounded-lg">
                  {item.photoKey ? <Photo photoKey={item.photoKey} sizes="96px" className="h-full w-full" /> : <Garment names={[name]} seed={name} className="h-full w-full" />}
                </Link>
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between gap-3">
                    <Link href={`/p/${item.variant.product.slug}`} className="py-0.5 font-semibold hover:underline">{name}</Link>
                    <p className="font-semibold tabular-nums">{formatPaise(item.totalPaise)}</p>
                  </div>
                  <p className="mt-0.5 text-sm text-stone-500">
                    {[variantLabel(item.variant), `${formatPaise(item.variant.pricePaise)} each`].filter(Boolean).join(" · ")}
                  </p>
                  {!item.available && (
                    <p role="alert" className="mt-1 text-sm font-medium text-red-700">
                      {item.variant.stock ? `Only ${item.variant.stock} left` : "Sold out. Remove it to continue."}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-4">
                    <div className="flex items-center rounded-lg border border-stone-300">
                      {change(item.quantity - 1, `One less ${name}`, "−", item.quantity <= 1)}
                      <span className="w-8 text-center font-semibold tabular-nums">{item.quantity}</span>
                      {change(item.quantity + 1, `One more ${name}`, "+", item.quantity >= Math.min(MAX_QUANTITY, item.variant.stock))}
                    </div>
                    <form action="/cart/update" method="post">
                      <input type="hidden" name="variantId" value={item.variantId} />
                      <input type="hidden" name="quantity" value={0} />
                      <button className="py-2 text-sm text-stone-500 hover:underline">Remove</button>
                    </form>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        <aside className="shop-panel text-stone-900 lg:sticky lg:top-40">
          <h2 className="mb-4 font-semibold">Order summary</h2>
          {short > 0 && <p className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">Add {formatPaise(short)} more for free delivery.</p>}
          {cart.coupon ? (
            <form action="/cart/coupon" method="post" className="mb-4 flex items-center justify-between rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
              <span><strong className="font-mono">{cart.coupon}</strong> applied</span>
              <button className="underline">Remove</button>
            </form>
          ) : (
            <form action="/cart/coupon" method="post" className="mb-4">
              <div className="flex gap-2">
                <input name="code" required maxLength={20} aria-label="Discount code" placeholder="Discount code" defaultValue={code} className="shop-input !mt-0 !py-2 !text-sm uppercase" />
                <button className="shop-button !px-4 !py-2 !text-sm">Apply</button>
              </div>
              {cart.couponError && <p role="alert" className="mt-1.5 text-sm text-red-700">{cart.couponError}</p>}
            </form>
          )}
          <Totals {...cart} unknown={cart.refused ? "Not available" : undefined} />
          {cart.refused && <p role="alert" className="mt-3 text-sm text-red-700">This shop does not deliver to {pincode} yet.</p>}
          {shipping.places.length > 0 && <PincodeCheck shipping={shipping} pincode={pincode} inCart />}
          {cart.canCheckout
            ? <Link href="/checkout" className="shop-button mt-6 w-full">Checkout</Link>
            : <p className="mt-4 text-sm text-red-700">Fix the items marked above to check out.</p>}
          <Link href="/shop" className="mt-2 block py-2 text-center text-sm hover:underline">Continue shopping</Link>
        </aside>
      </div>
    </>
  );
}
