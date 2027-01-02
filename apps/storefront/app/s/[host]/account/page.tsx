import { formatPaise, getOrder, listShopperOrders, parseProfile, whatsappUrl } from "@fashionos/core";
import { ArrowIcon, BagIcon, DeliveryIcon } from "@fashionos/ui";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { AccountForms } from "@/components/account-forms";
import { orderState } from "@/components/order-view";
import { PostForm } from "@/components/post-form";
import { SavedAddress } from "@/components/saved-address";
import { readCart } from "@/lib/cart";
import { getShopper, readDetails, readWishlist } from "@/lib/shopper";
import { getStore } from "@/lib/store";

export const metadata: Metadata = { title: "Your account" };

type Props = { params: Promise<{ host: string }>; searchParams: Promise<{ new?: string; next?: string; before?: string }> };

const things = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const date = (d: Date) => d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" });

export default async function Account({ params, searchParams }: Props) {
  const store = await getStore((await params).host);
  if (store.status === "PAUSED") return null;
  const [shopper, details, saved, cart, jar, query] = await Promise.all([getShopper(store.id), readDetails(), readWishlist(store.id), readCart(), cookies(), searchParams]);
  const items = cart.reduce((sum, line) => sum + line.quantity, 0);
  const { whatsapp } = parseProfile(store.profile);
  const tiles = [
    { href: "/wishlist", icon: <span aria-hidden className="text-2xl leading-none">♡</span>, title: "Wishlist", text: things(saved.length, "saved item") },
    { href: "/cart", icon: <BagIcon className="h-6 w-6" />, title: "Cart", text: things(items, "item") },
  ];
  const tileList = (all: typeof tiles) => (
    <ul className="grid gap-3 sm:grid-cols-2">
      {all.map((t) => (
        <li key={t.title}>
          <Link href={t.href} className="shop-panel flex h-full items-center gap-4 !py-4 text-stone-900 hover:shadow-md">
            <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-[var(--shop-primary)]/10 text-[var(--shop-primary)]">{t.icon}</span>
            <span className="min-w-0 flex-1"><span className="block font-semibold">{t.title}</span><span className="block text-sm text-stone-500">{t.text}</span></span>
            <ArrowIcon className="h-4 w-4 flex-none" />
          </Link>
        </li>
      ))}
    </ul>
  );

  if (!shopper) {
    const id = jar.get("last_order")?.value;
    const order = id ? await getOrder(store.id, id) : null;
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <header>
          <h1 className="shop-heading text-3xl font-semibold">Your account</h1>
          <p className="mt-2 opacity-70">Sign in to see all your orders and order faster. You can also shop without an account.</p>
        </header>
        <AccountForms joining={query.new === "1"} next={query.next === "/checkout" ? "/checkout" : "/account"} whatsapp={whatsapp && whatsappUrl(whatsapp, `Hello ${store.name}, I forgot my password. Please send me a new link.`)} />
        {tileList([{ href: order ? "/order/placed" : "/track", icon: <DeliveryIcon className="h-6 w-6" />, title: order ? `Order #${order.number}` : "Track an order",
          text: order ? `${formatPaise(order.totalPaise)} · see where it is` : "With your order number and mobile" }, ...tiles])}
        {details.name && (
          <section aria-labelledby="details" className="shop-panel text-stone-900">
            <h2 id="details" className="font-semibold">Saved on this device</h2>
            <p className="mt-3 break-words text-sm leading-relaxed text-stone-600">
              {details.name}<br />{details.address}<br />{[details.city, details.state, details.pincode].filter(Boolean).join(", ")}<br />{details.phone}
            </p>
            <form action="/account/forget" method="post" className="mt-4">
              <button className="rounded-[var(--shop-button-radius)] border border-stone-300 px-4 py-2 text-sm font-semibold hover:border-red-600 hover:text-red-700">Forget these details and my last order</button>
            </form>
          </section>
        )}
      </div>
    );
  }

  const before = /^\d{1,9}$/.test(String(query.before)) ? Number(query.before) : undefined;
  const { orders, older } = await listShopperOrders(store.id, shopper.id, before);
  const address = shopper.address as Record<string, string>;
  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="shop-heading break-words text-3xl font-semibold">Hello, {shopper.name.split(" ")[0]}</h1>
          <p className="mt-1 opacity-70">{shopper.phone}</p>
        </div>
        <form action="/account/leave" method="post"><button className="py-2 text-sm font-semibold underline underline-offset-4">Sign out</button></form>
      </header>
      {tileList(tiles)}
      <section aria-labelledby="orders">
        <h2 id="orders" className="shop-heading mb-3 text-2xl font-semibold">Your orders</h2>
        {orders.length === 0 ? (
          <div className="shop-panel text-center text-stone-900">
            <p className="text-stone-500">Nothing here yet. Orders you place while signed in are kept here.</p>
            <Link href="/shop" className="shop-button mt-5">Start shopping</Link>
          </div>
        ) : (
          <ul className="space-y-3">
            {orders.map((o) => (
              <li key={o.id}>
                <Link href={`/account/orders/${o.id}`} className="shop-panel flex items-center gap-4 !py-4 text-stone-900 hover:shadow-md">
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1"><strong>#{o.number}</strong><span className="rounded-full bg-[var(--shop-primary)]/10 px-2.5 py-0.5 text-xs font-semibold text-[var(--shop-primary)]">{orderState(o)}</span></span>
                    <span className="mt-1 block truncate text-sm text-stone-500">{o.items.map((i) => `${i.title}${i.quantity > 1 ? ` × ${i.quantity}` : ""}`).join(", ")}</span>
                    <span className="mt-1 block text-sm tabular-nums">{date(o.createdAt)} · {formatPaise(o.totalPaise)}</span>
                  </span>
                  <ArrowIcon className="h-4 w-4 flex-none" />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {(older || before) && (
          <p className="mt-4 flex gap-6 text-sm font-semibold">
            {before && <Link href="/account#orders" className="py-2 underline underline-offset-4">Newest orders</Link>}
            {older && <Link href={`/account?before=${older}#orders`} className="py-2 underline underline-offset-4">Older orders</Link>}
          </p>
        )}
      </section>
      <section aria-labelledby="address" className="shop-panel text-stone-900">
        <h2 id="address" className="mb-4 font-semibold">Delivery address</h2>
        <SavedAddress saved={address} suggested={{ ...details, name: shopper.name, phone: shopper.phone }} />
      </section>
      <section aria-labelledby="settings" className="shop-panel text-stone-900">
        <h2 id="settings" className="font-semibold">Account settings</h2>
        <details className="mt-3 border-t border-stone-200 pt-3">
          <summary className="cursor-pointer py-1 text-sm font-semibold">Change your name</summary>
          <PostForm action="/account/name" submit="Save name" className="mt-3 grid max-w-sm gap-4" fields={[{ name: "name", label: "Full name", value: shopper.name, autoComplete: "name", maxLength: 80 }]} />
        </details>
        <details className="mt-3 border-t border-stone-200 pt-3">
          <summary className="cursor-pointer py-1 text-sm font-semibold">Change your password</summary>
          <PostForm action="/account/password" submit="Change password" className="mt-3 grid max-w-sm gap-4" fields={[
            { name: "current", label: "Current password", type: "password", autoComplete: "current-password", maxLength: 128 },
            { name: "password", label: "New password", type: "password", autoComplete: "new-password", hint: "At least 8 characters", maxLength: 128 },
          ]} />
        </details>
      </section>
    </div>
  );
}
