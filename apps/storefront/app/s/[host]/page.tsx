import { bannerState, mediaUrl, parseHome, parseProfile, percentOff } from "@fashionos/core";
import { ArrowIcon } from "@fashionos/ui";
import Link from "next/link";
import { Banners } from "@/components/banners";
import { Assurances, CategoryTiles, Hero } from "@/components/home-sections";
import { ProductList } from "@/components/product-grid";
import { getCategories, getProductPage } from "@/lib/catalogue";
import { readFilters } from "@/lib/filters";
import { deliveryLine } from "@/lib/delivery";
import { getStore } from "@/lib/store";

type Props = { params: Promise<{ host: string }> };

const off = (p: { variants: { pricePaise: number; mrpPaise: number | null }[] }) =>
  percentOff(p.variants[0]?.pricePaise ?? 0, p.variants[0]?.mrpPaise);

function Heading({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <header className="mb-6">
      <p className="shop-eyebrow">{eyebrow}</p>
      <h2 className="shop-heading shop-title">{title}</h2>
    </header>
  );
}

export default async function ShopHome({ params }: Props) {
  const store = await getStore((await params).host);
  if (store.status === "PAUSED") return null;
  const home = parseHome(store.home);
  const show = home.sections;
  const [all, { products, nextCursor }, onOffer] = await Promise.all([
    getCategories(store.id),
    getProductPage(store.id),
    show.offers ? getProductPage(store.id, undefined, readFilters({ offer: "1", stock: "1" })) : null,
  ]);
  const slides = home.banners.filter((b) => bannerState(b) === "live")
    .map(({ id, heading, text, button, link, imageKey }) => ({ id, heading, text, button, link, image: imageKey && mediaUrl(imageKey) }));
  const categories = all.filter((c) => c._count.products > 0);
  const profile = parseProfile(store.profile);
  // Full rows of four once there are enough to choose from.
  const latest = products.slice(0, products.length > 4 ? Math.min(8, products.length - (products.length % 4)) : 4);
  // The best savings first.
  const offers = (onOffer?.products ?? []).filter((p) => p.variants.some((v) => v.stock > 0)).sort((a, b) => off(b) - off(a)).slice(0, 4);

  return (
    <div className="-mt-8 sm:-mt-12">
      {slides.length > 0 ? (
        <div className="pt-4 sm:pt-6">
          <h1 className="sr-only">{store.name}</h1>
          <Banners slides={slides} />
        </div>
      ) : (
        <Hero name={store.name} tagline={profile.tagline} categories={categories} photoKey={profile.bannerKey || products.find((p) => p.images[0])?.images[0]?.key} />
      )}
      {show.assurances && <Assurances delivery={deliveryLine(store.shipping)} />}
      {show.categories && categories.length > 0 && <CategoryTiles categories={categories} />}
      {offers.length > 0 && (
        <section className="shop-band mt-14 bg-[var(--shop-primary)]/5 py-12">
          <Heading eyebrow="Save more" title="On offer" />
          <ProductList products={offers} />
          <p className="mt-8 text-center"><Link href="/shop?offer=1" className="shop-button">See all offers <ArrowIcon className="h-4 w-4" /></Link></p>
        </section>
      )}
      {show.newArrivals && (
        <section id="new" className="scroll-mt-32 pt-14">
          <Heading eyebrow="Just in" title="New arrivals" />
          {latest.length === 0 ? (
            <p className="py-12 text-center opacity-70">New arrivals are coming soon. Please visit again.</p>
          ) : <ProductList products={latest} />}
          {(nextCursor || products.length > latest.length) && (
            <p className="mt-10 text-center">
              <Link href="/shop" className="inline-flex items-center gap-2 rounded-full border-2 border-[var(--shop-primary)] px-8 py-3 text-sm font-semibold text-[var(--shop-primary)] hover:bg-[var(--shop-primary)] hover:text-white">
                View all products <ArrowIcon className="h-4 w-4" />
              </Link>
            </p>
          )}
        </section>
      )}
      {show.about && profile.about && (
        <section className="shop-card mt-14 border border-stone-100 bg-white px-6 py-10 text-center text-stone-900 shadow-sm sm:px-12">
          <p className="shop-eyebrow justify-center">Our story</p>
          <h2 className="shop-heading shop-title">About {store.name}</h2>
          <p className="mx-auto mt-4 line-clamp-4 max-w-2xl text-sm leading-relaxed text-stone-600 sm:text-base">{profile.about}</p>
          <Link href="/about" className="mt-5 inline-block text-sm font-semibold text-[var(--shop-primary)] underline">Read more</Link>
        </section>
      )}
    </div>
  );
}
