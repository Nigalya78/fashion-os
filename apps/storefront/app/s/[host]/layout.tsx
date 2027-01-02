import { mediaUrl, menuLinks, parseHome, parseHost, paymentWords, parseProfile, whatsappUrl } from "@fashionos/core";
import { parseTheme, themeCssVariables } from "@fashionos/themes";
import { BagIcon, CategoryIcon, HomeIcon, ProductIcon } from "@fashionos/ui";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense, type CSSProperties, type ReactNode } from "react";
import { PageProgress } from "@/components/page-progress";
import { KeepWishlist } from "@/components/keep-wishlist";
import { ShopFooter } from "@/components/shop-footer";
import { ShopNav } from "@/components/shop-nav";
import { readCart } from "@/lib/cart";
import { getCategories, hasOffers } from "@/lib/catalogue";
import { deliveryLine } from "@/lib/delivery";
import { hasLooseWishlist, readWishlist } from "@/lib/shopper";
import { siteUrl } from "@/lib/site";
import { getStore } from "@/lib/store";

type Props = { params: Promise<{ host: string }>; children: ReactNode };

export async function generateMetadata({ params }: Omit<Props, "children">): Promise<Metadata> {
  const store = await getStore((await params).host);
  const { tagline, about, logoKey, bannerKey } = parseProfile(store.profile);
  const description = tagline || about.slice(0, 160) || undefined;
  const picture = bannerKey || logoKey;
  return {
    metadataBase: await siteUrl(store.domain),
    title: { default: store.name, template: `%s | ${store.name}` },
    description,
    // What WhatsApp, Instagram and others show when the link is shared.
    openGraph: { type: "website", siteName: store.name, title: store.name, description, locale: "en_IN", ...(picture && { images: [mediaUrl(picture)] }) },
  };
}

// What surrounds every page, in each template's manner.
const looks = {
  modern: {
    announcement: "bg-[var(--shop-primary)] text-white tracking-wide",
    header: "border-b border-stone-200 bg-white text-stone-900",
  },
  classic: {
    announcement: "bg-[var(--shop-primary)] text-white uppercase tracking-[0.18em]",
    header: "border-b border-[var(--shop-primary)]/25 bg-[var(--shop-background)]",
  },
  soft: {
    announcement: "bg-[color-mix(in_srgb,var(--shop-primary)_14%,white)] font-bold text-[var(--shop-primary)]",
    header: "",
  },
};

// The one layout every shop shares. The template decides how it looks, the palette its colours.
export default async function ShopLayout({ params, children }: Props) {
  const { host } = await params;
  const store = await getStore(host);
  // One address for shoppers. A domain that is taken off or runs out is cleared, and the free address opens the shop again.
  if (store.domain && parseHost(decodeURIComponent(host), process.env.ROOT_DOMAIN ?? "localhost")?.kind === "subdomain") {
    redirect(`https://${store.domain}${(await headers()).get("x-shop-path") ?? "/"}`);
  }
  const theme = parseTheme(store.theme);
  const paused = store.status === "PAUSED";
  const [cart, categories, saved, offers, loose] = await Promise.all([readCart(), paused ? [] : getCategories(store.id), paused ? [] : readWishlist(store.id), paused ? false : hasOffers(store.id), paused ? false : hasLooseWishlist(store.id)]);
  const profile = parseProfile(store.profile);
  const items = cart.reduce((sum, line) => sum + line.quantity, 0);
  const style = themeCssVariables(theme) as CSSProperties;
  const template = theme.style;
  const look = looks[template];
  const home = parseHome(store.home);
  // Offers only while there are some.
  const menu = home.menu.filter((name) => name !== "offers" || offers).map((name) => menuLinks[name]);

  return (
    <div id="top" style={style} data-template={template} className="flex min-h-screen flex-col overflow-x-clip bg-[var(--shop-background)] font-[family-name:var(--shop-font)] text-[var(--shop-text)]">
      <Suspense><PageProgress /></Suspense>
      {!paused && (
        <p className={`text-balance px-4 py-2 text-center text-[11px] sm:text-xs ${look.announcement}`}>
          {home.announcement || `${deliveryLine(store.shipping)} · ${paymentWords(store.payment).title}`}
        </p>
      )}
      <header className={`sticky top-0 z-30 ${look.header}`}>
        {paused ? (
          <p className="shop-heading shop-container py-4 text-2xl font-bold text-[var(--shop-primary)]">{store.name}</p>
        ) : (
          <ShopNav more={menu} template={template} storeName={store.name} logo={profile.logoKey && mediaUrl(profile.logoKey, true)} items={items} saved={saved.length}
            tagline={profile.tagline} phone={profile.phone} whatsapp={profile.whatsapp && whatsappUrl(profile.whatsapp, `Hello ${store.name}, I have a question.`)}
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
      {loose && <KeepWishlist />}
      <ShopFooter template={template} storeName={store.name} logo={profile.logoKey && mediaUrl(profile.logoKey, true)} profile={profile}
        payment={paymentWords(store.payment)} delivery={deliveryLine(store.shipping)} categories={categories} offers={offers} arrivals={home.sections.newArrivals} paused={paused} />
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
          <Link href="/categories" className="flex flex-col items-center gap-0.5 py-2"><CategoryIcon /> Categories</Link>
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
