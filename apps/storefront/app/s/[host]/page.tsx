import { bannerState, homePoints, paymentWords, parseHome, parseProfile, percentOff, priceSteps, whatsappUrl } from "@fashionos/core";
import { parseTheme } from "@fashionos/themes";
import { ArrowIcon } from "@fashionos/ui";
import Link from "next/link";
import { Banners } from "@/components/banners";
import { Garment } from "@/components/garment";
import { Assurances, CategoryTiles, Heading, HelpBand, Hero, PriceTiles } from "@/components/home-sections";
import { Photo } from "@/components/photo";
import { ProductList } from "@/components/product-grid";
import { getBestsellers, getCategories, getPhotographed, getProductPage } from "@/lib/catalogue";
import { readFilters } from "@/lib/filters";
import { deliveryLine } from "@/lib/delivery";
import { getStore } from "@/lib/store";

type Props = { params: Promise<{ host: string }> };

const off = (p: { variants: { pricePaise: number; mrpPaise: number | null }[] }) =>
  percentOff(p.variants[0]?.pricePaise ?? 0, p.variants[0]?.mrpPaise);

export default async function ShopHome({ params }: Props) {
  const store = await getStore((await params).host);
  if (store.status === "PAUSED") return null;
  const home = parseHome(store.home);
  const template = parseTheme(store.theme).style;
  const show = home.sections;
  const { words } = home;
  const [categories, { products, nextCursor }, onOffer, cheapest, dearest, bestsellers] = await Promise.all([
    getCategories(store.id),
    getProductPage(store.id),
    getProductPage(store.id, undefined, readFilters({ offer: "1", stock: "1" })),
    show.prices ? getProductPage(store.id, undefined, { sort: "price-low" }) : { products: [] },
    show.prices ? getProductPage(store.id, undefined, { sort: "price-high" }) : { products: [] },
    show.bestsellers ? getBestsellers(store.id) : [],
  ]);
  const slides = await Promise.all(home.banners.filter((b) => bannerState(b) === "live")
    .map(async (b, index) => {
      // Without a picture of its own, a banner borrows one from what it opens.
      const category = categories.find((c) => b.link === `/c/${c.slug}`);
      const offer = b.link === "/shop?offer=1";
      const near = (offer ? onOffer.products : products).filter((p) => p.images[0] && (!category || p.categoryId === category.id));
      const pictured = near.length || b.imageKey || category?.imageKey ? near : (await getPhotographed(store.id, category?.slug, offer)).products;
      const key = b.imageKey || category?.imageKey || pictured[index % pictured.length]?.images[0]?.key;
      return {
        id: b.id, heading: b.heading, text: b.text, button: b.button, link: b.link,
        label: b.to ? `Until ${new Date(`${b.to}T12:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "UTC" })}` : "",
        picture: key ? <Photo photoKey={key} eager={!index} sizes="(min-width: 768px) 50vw, 100vw" className={`h-full w-full ${b.imageKey ? "" : "object-top"}`} />
          : <Garment names={[category?.name, products[0]?.title, "dress"]} seed={b.id} className="h-full w-full" />,
      };
    }));
  const profile = parseProfile(store.profile);
  // Full rows of four once there are enough to choose from.
  const latest = products.slice(0, products.length > 4 ? Math.min(8, products.length - (products.length % 4)) : 4);
  // The best savings first.
  const onSale = onOffer.products.filter((p) => p.variants.some((v) => v.stock > 0));
  const offers = show.offers ? onSale.sort((a, b) => off(b) - off(a)).slice(0, 4) : [];

  const from = cheapest.products[0]?.variants[0]?.pricePaise;
  const to = dearest.products[0]?.variants[0]?.pricePaise;
  const steps = show.prices && from !== undefined && to !== undefined ? priceSteps(from, to) : [];

  const assurances = <Assurances template={template} points={homePoints(words, deliveryLine(store.shipping), paymentWords(store.payment))} />;

  return (
    <div className="-mt-8 sm:-mt-12">
      {slides.length > 0 ? (
        <>
          <h1 className="sr-only">{store.name}</h1>
          <Banners slides={slides} template={template} />
        </>
      ) : (
        <Hero template={template} hasOffers={onSale.length > 0} words={words} name={store.name} tagline={profile.tagline} categories={categories}
          photoKey={profile.bannerKey || products.find((p) => p.images[0])?.images[0]?.key} />
      )}
      {/* Soft shops lead with their round categories; the others with the delivery points. */}
      {show.assurances && template !== "soft" && assurances}
      {show.categories && categories.length > 0 && <CategoryTiles template={template} categories={categories} label={words.categoriesLabel} title={words.categoriesTitle} />}
      {steps.length > 0 && <PriceTiles template={template} steps={steps} />}
      {offers.length > 0 && (
        <section className={{
          modern: "pt-16",
          classic: "shop-band mt-14 border-y border-[var(--shop-primary)]/20 bg-[var(--shop-primary)]/5 py-12",
          soft: "mt-14 rounded-[2rem] bg-[var(--shop-primary)]/10 px-3 py-10 sm:rounded-[2.5rem] sm:px-8",
        }[template]}>
          <Heading eyebrow={words.offersLabel || "Save more"} title={words.offersTitle || "On offer"} href="/shop?offer=1" link="See all offers" />
          <ProductList teaser products={offers} />
        </section>
      )}
      {/* One or two sales do not make a bestseller list. */}
      {bestsellers.length >= 3 && (
        <section id="bestsellers" className="scroll-mt-32 pt-14">
          <Heading eyebrow="Loved by many" title="Bestsellers" href="/shop" />
          <ProductList teaser products={bestsellers} />
        </section>
      )}
      {show.newArrivals && (
        <section id="new" className="scroll-mt-32 pt-14">
          <Heading eyebrow={words.newLabel || "Just in"} title={words.newTitle || "New arrivals"} href={latest.length ? "/shop" : undefined} />
          {latest.length === 0 ? (
            <p className="py-12 text-center opacity-70">New arrivals are coming soon. Please visit again.</p>
          ) : <ProductList teaser products={latest} />}
          {(nextCursor || products.length > latest.length) && (
            <p className="mt-10 text-center">
              <Link href="/shop" className="shop-button">View all products <ArrowIcon className="h-4 w-4" /></Link>
            </p>
          )}
        </section>
      )}
      {show.assurances && template === "soft" && assurances}
      {show.help && (profile.whatsapp || profile.phone) && (
        <HelpBand template={template} phone={profile.phone}
          whatsapp={profile.whatsapp && whatsappUrl(profile.whatsapp, `Hello ${store.name}, please help me choose.`)} />
      )}
      {show.about && profile.about && (
        <section className={`mt-14 px-6 py-10 text-center sm:px-12 sm:py-14 ${{
          modern: "shop-band bg-[var(--shop-primary)]/8 sm:!py-20",
          classic: "border-4 border-double border-[var(--shop-primary)]/40",
          soft: "rounded-[2rem] bg-white text-stone-900 shadow-sm sm:rounded-[2.5rem]",
        }[template]}`}>
          <p className="shop-eyebrow justify-center">{words.aboutLabel || "Our story"}</p>
          <h2 className="shop-heading shop-title">{words.aboutTitle || `About ${store.name}`}</h2>
          <p className="mx-auto mt-4 line-clamp-4 max-w-2xl text-sm leading-relaxed opacity-75 sm:text-base">{profile.about}</p>
          <Link href="/about" className="mt-5 inline-block py-1 text-sm font-semibold underline underline-offset-4">Read more</Link>
        </section>
      )}
    </div>
  );
}
