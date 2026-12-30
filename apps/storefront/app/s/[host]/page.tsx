import { parseProfile, percentOff } from "@fashionos/core";
import { ArrowIcon } from "@fashionos/ui";
import Link from "next/link";
import { Assurances, CategoryTiles, Hero } from "@/components/home-sections";
import { ProductList } from "@/components/product-grid";
import { getCategories, getProductPage } from "@/lib/catalogue";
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
  const [all, { products, nextCursor }] = await Promise.all([getCategories(store.id), getProductPage(store.id)]);
  const categories = all.filter((c) => c._count.products > 0);
  const profile = parseProfile(store.profile);
  // Full rows of four once there are enough to choose from.
  const latest = products.slice(0, products.length > 4 ? Math.min(8, products.length - (products.length % 4)) : 4);
  // The best savings among the newest products.
  const offers = products.filter((p) => off(p) > 0 && p.variants.some((v) => v.stock > 0)).sort((a, b) => off(b) - off(a)).slice(0, 4);

  return (
    <div className="-mt-8 sm:-mt-12">
      <Hero name={store.name} tagline={profile.tagline} categories={categories} photoKey={profile.bannerKey || products.find((p) => p.images[0])?.images[0]?.key} />
      <Assurances delivery={deliveryLine(store.shipping)} />
      {categories.length > 0 && <CategoryTiles categories={categories} />}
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
      {offers.length > 0 && (
        <section className="shop-band -mb-24 mt-14 bg-[var(--shop-primary)]/5 py-12 sm:-mb-28">
          <Heading eyebrow="Save more" title="On offer" />
          <ProductList products={offers} />
        </section>
      )}
    </div>
  );
}
