import { formatPaise, getOrder } from "@fashionos/core";
import { ArrowIcon, BagIcon, DeliveryIcon } from "@fashionos/ui";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { readCart } from "@/lib/cart";
import { readDetails, readWishlist } from "@/lib/shopper";
import { getStore } from "@/lib/store";

export const metadata: Metadata = { title: "Your account" };

const things = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** What this phone remembers about the shopper. There is no sign-in. */
export default async function Account({ params }: { params: Promise<{ host: string }> }) {
  const store = await getStore((await params).host);
  if (store.status === "PAUSED") return null;
  const [details, saved, cart, jar] = await Promise.all([readDetails(), readWishlist(), readCart(), cookies()]);
  const id = jar.get("last_order")?.value;
  const order = id ? await getOrder(store.id, id) : null;
  const items = cart.reduce((sum, line) => sum + line.quantity, 0);
  const tiles = [
    { href: order ? "/order/placed" : "/track", icon: <DeliveryIcon className="h-6 w-6" />,
      title: order ? `Order #${order.number}` : "Track an order", text: order ? `${formatPaise(order.totalPaise)} · see where it is` : "With your order number and mobile" },
    { href: "/wishlist", icon: <span aria-hidden className="text-2xl leading-none">♡</span>, title: "Wishlist", text: things(saved.length, "saved item") },
    { href: "/cart", icon: <BagIcon className="h-6 w-6" />, title: "Cart", text: things(items, "item") },
  ];

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="shop-heading text-3xl font-semibold">{details.name ? `Hello, ${details.name.split(" ")[0]}` : "Your account"}</h1>
      <p className="mt-2 opacity-70">No sign-in needed. Your wishlist, cart and delivery details are kept on this device.</p>
      <ul className="mt-6 space-y-3">
        {tiles.map((t) => (
          <li key={t.title}>
            <Link href={t.href} className="shop-panel flex items-center gap-4 !py-4 text-stone-900 hover:shadow-md">
              <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-[var(--shop-primary)]/10 text-[var(--shop-primary)]">{t.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{t.title}</span>
                <span className="block text-sm text-stone-500">{t.text}</span>
              </span>
              <ArrowIcon className="h-4 w-4 flex-none" />
            </Link>
          </li>
        ))}
      </ul>
      <section aria-labelledby="details" className="shop-panel mt-6 text-stone-900">
        <h2 id="details" className="font-semibold">Delivery details</h2>
        {details.name ? (
          <>
            <p className="mt-3 break-words text-sm leading-relaxed text-stone-600">
              {details.name}<br />{details.address}<br />{[details.city, details.state, details.pincode].filter(Boolean).join(", ")}<br />{details.phone}
            </p>
            <form action="/account/forget" method="post" className="mt-4">
              <button className="rounded-[var(--shop-button-radius)] border border-stone-300 px-4 py-2 text-sm font-semibold hover:border-red-600 hover:text-red-700">Forget these details and my last order</button>
            </form>
          </>
        ) : <p className="mt-2 text-sm text-stone-500">Nothing saved yet. Tick “Remember my details” when you order and they will appear here.</p>}
      </section>
    </div>
  );
}
