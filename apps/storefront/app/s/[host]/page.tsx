import { Assurances, CategoryTiles, Hero, HowItWorks, Spotlights } from "@/components/home-sections";
import { ProductGrid } from "@/components/product-grid";
import { getCategories } from "@/lib/catalogue";
import { deliveryLine } from "@/lib/delivery";
import { getStore } from "@/lib/store";

type Props = { params: Promise<{ host: string }>; searchParams: Promise<{ cursor?: string }> };

export default async function ShopHome({ params, searchParams }: Props) {
  const store = await getStore((await params).host);
  const { cursor } = await searchParams;
  // Later pages are just the next products.
  const categories = cursor ? [] : (await getCategories(store.id)).filter((c) => c._count.products > 0);
  const delivery = deliveryLine(store.shipping);
  return (
    <div className="-mt-8 sm:-mt-12">
      {!cursor && (
        <>
          <Hero name={store.name} categories={categories} delivery={delivery} />
          <Assurances delivery={delivery} />
          {categories.length > 0 && <CategoryTiles categories={categories} />}
        </>
      )}
      <section id="new" className="scroll-mt-32 pt-16">
        <p className="shop-eyebrow">The edit</p>
        <h2 className="shop-heading shop-title mb-7">{cursor ? "More from the collection" : "New arrivals"}</h2>
        <ProductGrid storeId={store.id} cursor={cursor} />
      </section>
      {!cursor && (
        <>
          <Spotlights categories={categories} />
          <HowItWorks />
        </>
      )}
    </div>
  );
}
