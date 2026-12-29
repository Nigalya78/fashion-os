import { formatPaise, MAX_QUANTITY, priceCart } from "@fashionos/core";
import { BagIcon } from "@fashionos/ui";
import Link from "next/link";
import { Totals } from "@/components/totals";
import { readCart } from "@/lib/cart";
import { getStore } from "@/lib/store";

// Fixed messages: the address bar only chooses one.
const notices: Record<string, string> = {
  quantity: `Choose a quantity from 1 to ${MAX_QUANTITY}.`,
  unavailable: "That item is no longer available.",
  stock: "We added as many as we can: that is all the stock, or the most per item.",
  full: "Your cart is full. Remove something to add more.",
};

type Props = { params: Promise<{ host: string }>; searchParams: Promise<{ notice?: string }> };

export default async function CartPage({ params, searchParams }: Props) {
  const store = await getStore((await params).host);
  const cart = await priceCart(store.id, store.shipping, await readCart());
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
        {notice && <div className="mt-6">{notice}</div>}
        <Link href="/" className="shop-button mt-8">See products</Link>
      </div>
    );
  }
  return (
    <>
      <h1 className="shop-heading mb-8 text-3xl font-semibold">Your cart</h1>
      {notice}
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_22rem]">
        <ul className="shop-panel divide-y divide-stone-200 !py-0 text-stone-900">
          {cart.items.map((item) => (
            <li key={item.variantId} className="flex gap-4 py-5">
              <div aria-hidden className="shop-swatch h-28 w-20 flex-none">
                <span className="shop-heading text-3xl">{Array.from(item.variant.product.title)[0]}</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-3">
                  <Link href={`/p/${item.variant.product.slug}`} className="font-semibold hover:underline">{item.variant.product.title}</Link>
                  <p className="font-semibold tabular-nums">{formatPaise(item.totalPaise)}</p>
                </div>
                <p className="mt-0.5 text-sm text-stone-500">
                  {[item.variant.colour, item.variant.size].filter(Boolean).join(", ")}
                  {(item.variant.colour || item.variant.size) && " · "}{formatPaise(item.variant.pricePaise)} each
                </p>
                {!item.available && (
                  <p role="alert" className="mt-1 text-sm font-medium text-red-700">
                    {item.variant.stock ? `Only ${item.variant.stock} left` : "Sold out. Remove it to continue."}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-4">
                  <form action="/cart/update" method="post" className="flex items-center gap-2">
                    <input type="hidden" name="variantId" value={item.variantId} />
                    <input aria-label="Quantity" name="quantity" type="number" min={1} max={MAX_QUANTITY} defaultValue={item.quantity} key={item.quantity}
                      className="shop-input !mt-0 !w-20 !py-1.5 !text-sm" />
                    <button className="text-sm font-semibold text-[var(--shop-primary)] hover:underline">Update</button>
                  </form>
                  <form action="/cart/update" method="post">
                    <input type="hidden" name="variantId" value={item.variantId} />
                    <input type="hidden" name="quantity" value={0} />
                    <button className="text-sm text-stone-500 hover:underline">Remove</button>
                  </form>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <aside className="shop-panel text-stone-900 lg:sticky lg:top-40">
          <h2 className="mb-4 font-semibold">Order summary</h2>
          <Totals {...cart} />
          {cart.canCheckout
            ? <Link href="/checkout" className="shop-button mt-6 w-full">Checkout</Link>
            : <p className="mt-4 text-sm text-red-700">Fix the items marked above to check out.</p>}
          <Link href="/" className="mt-3 block text-center text-sm hover:underline">Continue shopping</Link>
        </aside>
      </div>
    </>
  );
}
