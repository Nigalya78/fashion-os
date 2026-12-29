import { getStyle, parseTheme, themeCssVariables } from "@fashionos/themes";
import { BagIcon, CategoryIcon, HomeIcon } from "@fashionos/ui";
import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { CategoryNav } from "@/components/category-nav";
import { readCart } from "@/lib/cart";
import { getCategories } from "@/lib/catalogue";
import { deliveryLine } from "@/lib/delivery";
import { getStore } from "@/lib/store";

type Props = { params: Promise<{ host: string }>; children: ReactNode };

export async function generateMetadata({ params }: Omit<Props, "children">): Promise<Metadata> {
  const store = await getStore((await params).host);
  return { title: store.name };
}

const headerClasses = {
  plain: "border-b border-stone-200 bg-white text-stone-900 shadow-sm",
  centred: "border-b-4 border-double border-[var(--shop-primary)] bg-[var(--shop-background)] text-[var(--shop-primary)]",
  tinted: "border-b border-[var(--shop-primary)]/20 bg-[color-mix(in_srgb,var(--shop-primary)_10%,white)] text-[var(--shop-primary)]",
};

// The one layout every shop shares. Palette and style only change how it looks.
export default async function ShopLayout({ params, children }: Props) {
  const store = await getStore((await params).host);
  const theme = parseTheme(store.theme);
  const paused = store.status === "PAUSED";
  const [cart, categories] = await Promise.all([readCart(), paused ? [] : getCategories(store.id)]);
  const items = cart.reduce((sum, line) => sum + line.quantity, 0);
  const style = themeCssVariables(theme) as CSSProperties;
  const { header } = getStyle(theme);
  const centred = header === "centred";

  return (
    <div style={style} className="flex min-h-screen flex-col overflow-x-clip bg-[var(--shop-background)] font-[family-name:var(--shop-font)] text-[var(--shop-text)]">
      {!paused && (
        <p className="bg-[var(--shop-primary)] px-4 py-2.5 text-center text-xs font-medium tracking-wide text-white sm:text-sm">
          {deliveryLine(store.shipping)} · Cash on delivery
        </p>
      )}
      <header className={`sticky top-0 z-10 ${headerClasses[header]}`}>
        <div className={`shop-container flex flex-wrap items-center gap-x-8 ${centred ? "justify-center" : ""}`}>
          <Link href="/" className={`shop-heading py-4 text-2xl font-bold text-[var(--shop-primary)] ${centred ? "flex-1 pl-16 text-center" : ""}`}>
            {store.name}
          </Link>
          {categories.length > 0 && (
            // Its own row on phones and for the centred style; beside the name otherwise.
            <div className={`order-last w-full min-w-0 [&>nav]:!px-0 ${centred ? "" : "lg:order-none lg:w-auto lg:flex-1"}`}>
              <CategoryNav categories={categories.map(({ slug, name }) => ({ slug, name }))} centred={centred} />
            </div>
          )}
          <Link href="/cart" aria-label={`Cart, ${items} items`} className="ml-auto flex items-center gap-2 py-4 text-sm font-semibold">
            <span className="relative">
              <BagIcon className="h-6 w-6" />
              {items > 0 && (
                <span aria-hidden className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--shop-text)] px-1 text-[10px] font-bold text-white">
                  {items}
                </span>
              )}
            </span>
            <span className="hidden sm:inline">Cart</span>
          </Link>
        </div>
      </header>
      <main className="shop-container flex-1 py-8 sm:py-12">
        {paused ? (
          <div className="py-24 text-center">
            <h1 className="shop-heading text-3xl font-semibold text-[var(--shop-primary)]">We&apos;ll be back soon</h1>
            <p className="mt-3 opacity-70">This shop is temporarily unavailable.</p>
          </div>
        ) : children}
      </main>
      <footer className="mt-16 border-t-4 border-[var(--shop-primary)] bg-[#111111] pb-16 text-white md:pb-0">
        <div className="shop-container grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr]">
          <div>
            <p className="shop-heading text-2xl font-semibold">{store.name}</p>
            {!paused && <p className="mt-3 max-w-sm text-sm leading-relaxed opacity-70">{deliveryLine(store.shipping)}. Pay in cash when your order arrives.</p>}
          </div>
          {!paused && (
            <>
              <nav aria-label="Shop links">
                <h2 className="text-xs font-bold uppercase tracking-[0.18em]">Shop</h2>
                <ul className="mt-4 space-y-2 text-sm">
                  <li><Link href="/" className="opacity-70 hover:opacity-100">All products</Link></li>
                  {categories.slice(0, 6).map((c) => (
                    <li key={c.id}><Link href={`/c/${c.slug}`} className="opacity-70 hover:opacity-100">{c.name}</Link></li>
                  ))}
                </ul>
              </nav>
              <nav aria-label="Order links">
                <h2 className="text-xs font-bold uppercase tracking-[0.18em]">Your order</h2>
                <ul className="mt-4 space-y-2 text-sm">
                  <li><Link href="/cart" className="opacity-70 hover:opacity-100">Cart</Link></li>
                  <li className="opacity-70">Cash on delivery</li>
                </ul>
              </nav>
            </>
          )}
        </div>
        <p className="shop-container border-t border-current/15 py-5 text-xs opacity-60">© {new Date().getFullYear()} {store.name}</p>
      </footer>
      {!paused && (
        <nav aria-label="Quick links" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-3 border-t border-stone-200 bg-white text-[11px] font-medium text-stone-600 md:hidden">
          <Link href="/" className="flex flex-col items-center gap-0.5 py-2"><HomeIcon /> Home</Link>
          <Link href="/#categories" className="flex flex-col items-center gap-0.5 py-2"><CategoryIcon /> Categories</Link>
          <Link href="/cart" className="flex flex-col items-center gap-0.5 py-2"><BagIcon /> Cart{items > 0 && ` (${items})`}</Link>
        </nav>
      )}
    </div>
  );
}
