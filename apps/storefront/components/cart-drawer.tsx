"use client";

import { MAX_QUANTITY } from "@fashionos/core/checkout-rules";
import { BagIcon, CloseIcon } from "@fashionos/ui";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { postInTurn } from "@/lib/queue";
import { Garment } from "./garment";

interface Item { id: string; title: string; href: string; choice: string; quantity: number; total: string; photo: string; stock: number; available: boolean }
interface Cart { gone: string[]; items: Item[]; subtotal: string; discount: string; delivery: string; settled: boolean; total: string; short: string; canCheckout: boolean }

/** Opens the panel from anywhere, for example after adding something. */
export const openCart = () => window.dispatchEvent(new Event("opencart"));

const step = "flex h-9 w-9 items-center justify-center text-lg disabled:opacity-30";

/** The cart, sliding in over the page. Without a script the button is simply a link to the cart page. */
export function CartDrawer({ count, className }: { count: number; className: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const panel = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [cart, setCart] = useState<Cart | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const [tidied, setTidied] = useState(false);
  const turn = useRef(0);

  /** False when the cart could not be read. An older answer never replaces a newer one. */
  const load = useCallback(async () => {
    const mine = ++turn.current;
    const answer: Cart | null = await fetch("/cart/summary").then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (mine === turn.current) {
      setFailed(!answer);
      if (answer) setCart(answer);
    }
    return answer;
  }, []);
  const show = useCallback(async () => {
    setOpen(true);
    setTidied(false);
    const gone = (await load())?.gone ?? [];
    if (!gone.length) return;
    // Take out what is no longer sold, as the cart page does, so it cannot fill the cart unseen.
    const answers = await Promise.all(gone.map((variantId) => postInTurn("/cart/update", new URLSearchParams({ variantId, quantity: "0" }))));
    if (!answers.every((r) => r?.ok)) return; // tried again the next time it opens
    setTidied(true);
    router.refresh();
  }, [load, router]);

  useEffect(() => {
    window.addEventListener("opencart", show);
    return () => window.removeEventListener("opencart", show);
  }, [show]);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (open) panel.current?.showModal();
    else panel.current?.close();
  }, [open]);

  async function change(item: Item, quantity: number) {
    setBusy(true);
    const response = await postInTurn("/cart/update", new URLSearchParams({ variantId: item.id, quantity: String(quantity) }));
    const fresh = response?.ok ? await load() : null;
    if (!response?.ok) setFailed(true);
    setBusy(false);
    // Offline, a refresh would reload the page and lose what is on it. The count in the header then waits for the next one.
    if (fresh) router.refresh();
  }

  // On these two pages the link goes to the cart page itself.
  const hasPanel = pathname !== "/cart" && pathname !== "/checkout";
  const press = (event: MouseEvent<HTMLAnchorElement>) => {
    // Opening in a new tab still works.
    if (event.metaKey || event.ctrlKey || event.shiftKey || !hasPanel) return;
    event.preventDefault();
    void show();
  };

  return (
    <>
      <Link href="/cart" data-panel={hasPanel || undefined} onClick={press} aria-label={`Cart, ${count} items`} className={className}>
        <BagIcon className="h-6 w-6" />
        {count > 0 && <span aria-hidden className="absolute right-0 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--shop-primary)] px-1 text-[10px] font-bold text-white">{count > 99 ? "99+" : count}</span>}
      </Link>
      <dialog ref={panel} aria-label="Your cart" onClose={() => setOpen(false)} onClick={(e) => e.target === e.currentTarget && setOpen(false)}
        className="shop-drawer shop-drawer-end bg-white text-stone-900">
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-3">
          <h2 className="shop-heading text-xl font-semibold">Your cart</h2>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close cart" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-stone-100"><CloseIcon /></button>
        </div>
        {failed && <p role="alert" className="m-5 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Could not load your cart. Check your connection, or <a href="/cart" className="font-semibold underline">open the cart page</a>.</p>}
        {tidied && <p role="status" className="mx-5 mt-5 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Something in your cart is no longer sold, so we took it out.</p>}
        {!cart && !failed && <p role="status" className="p-8 text-center text-sm text-stone-500">Loading…</p>}
        {cart && cart.items.length === 0 && (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <BagIcon className="h-10 w-10 text-[var(--shop-primary)]" />
            <p className="mt-4 font-semibold">Your cart is empty</p>
            <Link href="/shop" onClick={() => setOpen(false)} className="shop-button mt-5">See products</Link>
          </div>
        )}
        {cart && cart.items.length > 0 && (
          <>
            <ul className="flex-1 divide-y divide-stone-100 overflow-y-auto px-5">
              {cart.items.map((item) => (
                <li key={item.id} className="flex gap-3 py-4">
                  <Link href={item.href} onClick={() => setOpen(false)} tabIndex={-1} aria-hidden className="h-24 w-19 flex-none overflow-hidden rounded-lg">
                    {item.photo ? <img src={item.photo} alt="" className="h-full w-full object-cover" /> : <Garment names={[item.title]} seed={item.title} className="h-full w-full" />}
                  </Link>
                  <div className="min-w-0 flex-1 text-sm">
                    <div className="flex justify-between gap-3"><Link href={item.href} onClick={() => setOpen(false)} className="-my-1 min-w-0 break-words py-1 font-semibold hover:underline">{item.title}</Link><span className="font-semibold tabular-nums">{item.total}</span></div>
                    {item.choice && <p className="text-stone-500">{item.choice}</p>}
                    {!item.available && <p className="font-medium text-red-700">{item.stock ? `Only ${item.stock} left` : "Sold out"}</p>}
                    <div className="mt-2 flex items-center justify-between gap-3">
                      <div className="flex items-center rounded-lg border border-stone-300">
                        <button type="button" onClick={() => change(item, item.quantity - 1)} disabled={busy || item.quantity <= 1} aria-label={`One less ${item.title}`} className={step}>−</button>
                        <span className="w-7 text-center font-semibold tabular-nums">{item.quantity}</span>
                        <button type="button" onClick={() => change(item, item.quantity + 1)} disabled={busy || item.quantity >= Math.min(MAX_QUANTITY, item.stock)} aria-label={`One more ${item.title}`} className={step}>+</button>
                      </div>
                      <button type="button" onClick={() => change(item, 0)} disabled={busy} aria-label={`Remove ${item.title}`} className="py-2 text-stone-500 underline">Remove</button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <div className="border-t border-stone-200 p-5">
              {cart.short && <p className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">Add {cart.short} more for free delivery.</p>}
              <dl className="space-y-1 text-sm tabular-nums">
                {cart.discount && <div className="flex justify-between text-emerald-700"><dt>Discount</dt><dd>-{cart.discount}</dd></div>}
                <div className="flex justify-between text-stone-500"><dt>Delivery</dt><dd>{cart.delivery}</dd></div>
                <div className="flex justify-between text-lg font-semibold"><dt>{cart.settled ? "Total" : "Total before delivery"}</dt><dd>{cart.total}</dd></div>
              </dl>
              {cart.canCheckout ? <Link href="/checkout" className="shop-button mt-4 w-full">Checkout</Link> : <p className="mt-3 text-sm text-red-700">Change the items marked above to check out.</p>}
              <Link href="/cart" className="mt-2 block py-2 text-center text-sm font-semibold underline underline-offset-4">View cart and add a discount code</Link>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
