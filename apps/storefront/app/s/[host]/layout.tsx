import { mediaUrl, parseHome, parseProfile, whatsappUrl } from "@fashionos/core";
import { parseTheme, themeCssVariables } from "@fashionos/themes";
import { BagIcon, CategoryIcon, HomeIcon, ProductIcon } from "@fashionos/ui";
import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { ShopNav } from "@/components/shop-nav";
import { readCart } from "@/lib/cart";
import { getCategories, hasOffers } from "@/lib/catalogue";
import { deliveryLine } from "@/lib/delivery";
import { readWishlist } from "@/lib/shopper";
import { getStore } from "@/lib/store";

type Props = { params: Promise<{ host: string }>; children: ReactNode };

export async function generateMetadata({ params }: Omit<Props, "children">): Promise<Metadata> {
  const store = await getStore((await params).host);
  return { title: { default: store.name, template: `%s | ${store.name}` } };
}

// What surrounds every page, in each template's manner.
const looks = {
  modern: {
    announcement: "bg-[var(--shop-primary)] text-white tracking-wide",
    header: "border-b border-stone-200 bg-white text-stone-900",
    footer: "border-t border-stone-200 bg-white text-stone-900",
    heading: "font-semibold uppercase tracking-[0.18em]",
  },
  classic: {
    announcement: "bg-[var(--shop-primary)] text-white uppercase tracking-[0.18em]",
    header: "border-b border-[var(--shop-primary)]/25 bg-[var(--shop-background)]",
    footer: "border-t-4 border-double border-[var(--shop-primary)] bg-[color-mix(in_srgb,var(--shop-primary)_7%,var(--shop-background))] text-center",
    heading: "font-semibold uppercase tracking-[0.28em] text-[var(--shop-primary)]",
  },
  soft: {
    announcement: "bg-[color-mix(in_srgb,var(--shop-primary)_14%,white)] font-bold text-[var(--shop-primary)]",
    header: "",
    footer: "rounded-t-[2.5rem] bg-[color-mix(in_srgb,var(--shop-primary)_88%,black)] text-white",
    heading: "font-extrabold",
  },
};

// The one layout every shop shares. The template decides how it looks, the palette its colours.
export default async function ShopLayout({ params, children }: Props) {
  const store = await getStore((await params).host);
  const theme = parseTheme(store.theme);
  const paused = store.status === "PAUSED";
  const [cart, all, saved, offers] = await Promise.all([readCart(), paused ? [] : getCategories(store.id), readWishlist(), paused ? false : hasOffers(store.id)]);
  const profile = parseProfile(store.profile);
  // Menus leave out categories with nothing to show yet.
  const categories = all.filter((c) => c._count.products > 0);
  const hasCategoryTiles = parseHome(store.home).sections.categories && categories.length > 0;
  const items = cart.reduce((sum, line) => sum + line.quantity, 0);
  const style = themeCssVariables(theme) as CSSProperties;
  const template = theme.style;
  const look = looks[template];

  return (
    <div style={style} data-template={template} className="flex min-h-screen flex-col overflow-x-clip bg-[var(--shop-background)] font-[family-name:var(--shop-font)] text-[var(--shop-text)]">
      {!paused && (
        <div className={`text-[11px] sm:text-xs ${look.announcement}`}>
          {/* On wide screens: how to reach the shop on one side, help on the other. */}
          <div className="shop-container grid items-center py-2 text-center lg:grid-cols-[1fr_auto_1fr] lg:gap-6">
            <p className="hidden text-left lg:block">{profile.phone && <a href={`tel:${profile.phone}`} className="hover:underline">Call {profile.phone}</a>}</p>
            <p>{parseHome(store.home).announcement || `${deliveryLine(store.shipping)} · Cash on delivery`}</p>
            <nav aria-label="Help" className="hidden justify-end gap-5 lg:flex">
              <Link href="/track" className="hover:underline">Track order</Link>
              <Link href="/about" className="hover:underline">About and contact</Link>
            </nav>
          </div>
        </div>
      )}
      <header className={`sticky top-0 z-30 ${look.header}`}>
        {paused ? (
          <p className="shop-heading shop-container py-4 text-2xl font-bold text-[var(--shop-primary)]">{store.name}</p>
        ) : (
          <ShopNav template={template} storeName={store.name} logo={profile.logoKey && mediaUrl(profile.logoKey, true)} items={items} saved={saved.length}
            offers={offers} arrivals={parseHome(store.home).sections.newArrivals} phone={profile.phone} whatsapp={profile.whatsapp && whatsappUrl(profile.whatsapp, `Hello ${store.name}, I have a question.`)}
            categories={categories.map((c) => ({ id: c.id, slug: c.slug, name: c.name, count: c._count.products, image: c.imageKey && mediaUrl(c.imageKey, true) }))} />
        )}
      </header>
      <main className="shop-container flex-1 py-8 sm:py-12">
        {paused ? (
          <div className="py-24 text-center">
            <h1 className="shop-heading text-3xl font-semibold text-[var(--shop-primary)]">We&apos;ll be back soon</h1>
            <p className="mt-3 opacity-70">This shop is temporarily unavailable.</p>
          </div>
        ) : children}
      </main>
      <footer className={`mt-16 pb-16 md:pb-0 ${look.footer}`}>
        <div className="shop-container grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1.3fr]">
          <div>
            <p className="shop-heading text-2xl font-semibold">{store.name}</p>
            {!paused && <p className={`mt-3 max-w-sm text-sm leading-relaxed opacity-70 ${template === "classic" ? "mx-auto" : ""}`}>{profile.tagline || `${deliveryLine(store.shipping)}. Pay in cash when your order arrives.`}</p>}
            {!paused && profile.instagram && <a href={`https://instagram.com/${profile.instagram}`} target="_blank" rel="noreferrer" className="mt-4 inline-block py-1 text-sm font-semibold underline">Instagram @{profile.instagram}</a>}
          </div>
          {!paused && (
            <>
              {[
                ["Shop", [["/shop", "All products"], ...categories.slice(0, 5).map((c) => [`/c/${c.slug}`, c.name])]],
                ["Help", [["/track", "Track order"], ["/cart", "Cart"], ["/wishlist", "Wishlist"], ["/about", "About us"], ["/about#delivery", "Delivery"], ...(profile.returns ? [["/about#returns", "Returns"]] : [])]],
              ].map(([title, links]) => (
                <nav key={title as string} aria-label={title as string}>
                  <h2 className={`text-xs ${look.heading}`}>{title as string}</h2>
                  <ul className="mt-4 space-y-2 text-sm">
                    {(links as string[][]).map(([href, label]) => <li key={href}><Link href={href!} className="opacity-70 hover:opacity-100">{label}</Link></li>)}
                  </ul>
                </nav>
              ))}
              <address className="text-sm not-italic">
                <h2 className={`text-xs ${look.heading}`}>Contact</h2>
                <ul className="mt-4 space-y-2 opacity-80">
                  {profile.whatsapp && <li><a href={whatsappUrl(profile.whatsapp)} target="_blank" rel="noreferrer" className="hover:underline">WhatsApp {profile.whatsapp}</a></li>}
                  {profile.phone && <li><a href={`tel:${profile.phone}`} className="hover:underline">Call {profile.phone}</a></li>}
                  {profile.email && <li><a href={`mailto:${profile.email}`} className="break-all hover:underline">{profile.email}</a></li>}
                  {profile.address && <li>{profile.address}</li>}
                  <li>Cash on delivery</li>
                </ul>
              </address>
            </>
          )}
        </div>
        <p className="shop-container border-t border-current/15 py-5 text-xs opacity-60">© {new Date().getFullYear()} {store.name}</p>
      </footer>
      {!paused && profile.whatsapp && (
        <a href={whatsappUrl(profile.whatsapp, `Hello ${store.name}, I have a question.`)} target="_blank" rel="noreferrer" aria-label="Chat on WhatsApp"
          className="fixed bottom-20 right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-[#25d366] text-white shadow-lg hover:scale-105 md:bottom-6 md:right-6">
          <svg viewBox="0 0 24 24" aria-hidden className="h-7 w-7 fill-none stroke-current" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 21l1.6-4.6A8.5 8.5 0 1 1 8 19.6z" /><path d="M9 9c0 3 3 6 6 6l1-1.5-2-1-1 1c-1.2-.4-2.1-1.3-2.5-2.5l1-1-1-2z" />
          </svg>
        </a>
      )}
      {!paused && (
        <nav aria-label="Quick links" className="fixed inset-x-0 bottom-0 z-20 grid auto-cols-fr grid-flow-col border-t border-stone-200 bg-white text-[11px] font-medium text-stone-600 md:hidden">
          <Link href="/" className="flex flex-col items-center gap-0.5 py-2"><HomeIcon /> Home</Link>
          <Link href="/shop" className="flex flex-col items-center gap-0.5 py-2"><ProductIcon /> Shop</Link>
          {hasCategoryTiles && <Link href="/#categories" className="flex flex-col items-center gap-0.5 py-2"><CategoryIcon /> Categories</Link>}
          <Link href="/wishlist" className="flex flex-col items-center gap-0.5 py-2">
            <svg viewBox="0 0 24 24" aria-hidden className="h-5 w-5 fill-none stroke-current" strokeWidth={1.7}><path d="M12 20s-8-4.6-8-10.4A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8 2.6C20 15.4 12 20 12 20z" /></svg>
            Wishlist{saved.length > 0 && ` (${saved.length})`}
          </Link>
          <Link href="/cart" className="flex flex-col items-center gap-0.5 py-2"><BagIcon /> Cart{items > 0 && ` (${items})`}</Link>
        </nav>
      )}
    </div>
  );
}
