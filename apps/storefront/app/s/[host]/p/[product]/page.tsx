import { expireUnpaid, formatPaise, listProductsByIds, MAX_QUANTITY, mediaUrl, parseProfile, parseShipping, paymentWords, productReviews, whatsappUrl, type SizeRow } from "@fashionos/core";
import { CashIcon, CloseIcon, DeliveryIcon, SizeIcon } from "@fashionos/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { Gallery } from "@/components/gallery";
import { Garment } from "@/components/garment";
import { HeartButton } from "@/components/heart-button";
import { PincodeCheck } from "@/components/pincode-check";
import { ProductList } from "@/components/product-grid";
import { RememberSeen } from "@/components/remember-seen";
import { Reviews } from "@/components/reviews";
import { ShareButtons } from "@/components/share-buttons";
import { Stars } from "@/components/stars";
import { VariantPicker } from "@/components/variant-picker";
import { getProductBySlug, getProductPage } from "@/lib/catalogue";
import { deliveryLine } from "@/lib/delivery";
import { readPincode, readSeen, readWishlist } from "@/lib/shopper";
import { siteUrl } from "@/lib/site";
import { getStore } from "@/lib/store";

const LABELS: Record<string, string> = { washCare: "Wash care" };
const MEASURES = ["bust", "waist", "hip", "length"] as const;

type Props = { params: Promise<{ host: string; product: string }> };

async function load(params: Props["params"]) {
  const { host, product } = await params;
  const store = await getStore(host);
  const found = await getProductBySlug(store.id, decodeURIComponent(product));
  if (!found || !found.variants.length) notFound();
  return { store, product: found };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { store, product } = await load(params);
  const price = formatPaise(Math.min(...product.variants.map((v) => v.pricePaise)));
  const description = [price, product.description.replace(/\s+/g, " ").slice(0, 150)].filter(Boolean).join(" · ");
  // Without a photo of its own, a shared link shows the shop's picture, as its other pages do.
  const { bannerKey, logoKey } = parseProfile(store.profile);
  const picture = product.images[0] ? { url: mediaUrl(product.images[0].key), alt: product.title } : bannerKey || logoKey ? mediaUrl(bannerKey || logoKey) : null;
  return {
    title: product.title,
    description,
    alternates: { canonical: `/p/${product.slug}` },
    openGraph: {
      type: "website", siteName: store.name, title: product.title, description, url: `/p/${product.slug}`, locale: "en_IN",
      ...(picture && { images: [picture] }),
    },
  };
}

export default async function ProductPage({ params }: Props) {
  const { store, product } = await load(params);
  // What is kept aside for somebody whose time to pay is over goes back on sale for the next visitor.
  if (product.variants.some((v) => !v.stock)) after(() => expireUnpaid(store.id));
  const profile = parseProfile(store.profile);
  const [saved, similar, rated, pincode, viewed] = await Promise.all([
    readWishlist(store.id),
    getProductPage(store.id, product.category?.isVisible ? product.category.slug : undefined),
    productReviews(store.id, product.id),
    readPincode(store.id),
    readSeen().then((ids) => listProductsByIds(store.id, ids.filter((id) => id !== product.id))),
  ]);
  const related = similar.products.filter((p) => p.id !== product.id).slice(0, 4);
  // Not what is on the page already.
  const shown = new Set(related.map((p) => p.id));
  const seen = viewed.filter((p) => !shown.has(p.id)).slice(0, 4);
  const details = Object.entries(product.attributes as Record<string, string>).filter(([, value]) => value);
  const chart = product.sizeChart as SizeRow[];
  const measures = MEASURES.filter((m) => chart.some((row) => row[m] !== undefined));
  const hasGuide = chart.length > 0 && measures.length > 0;
  const site = await siteUrl(store.domain);
  // Lets search engines show the price, stock and stars.
  const facts = {
    "@context": "https://schema.org", "@type": "Product", name: product.title, description: product.description || undefined, sku: product.code || undefined,
    image: product.images.map((i) => new URL(mediaUrl(i.key), site).href),
    offers: product.variants.map((v) => ({
      "@type": "Offer", url: new URL(`/p/${product.slug}`, site).href, priceCurrency: "INR", price: (v.pricePaise / 100).toFixed(2),
      availability: `https://schema.org/${v.stock > 0 ? "InStock" : "OutOfStock"}`,
    })),
    ...(rated.count > 0 && { aggregateRating: { "@type": "AggregateRating", ratingValue: rated.average, reviewCount: rated.count } }),
  };
  const section = "border-t border-current/10 py-4";
  const summary = "cursor-pointer text-sm font-semibold";

  return (
    <>
      {/* The escape keeps a seller's text from closing the tag. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(facts).replace(/</g, "\\u003c") }} />
      <nav aria-label="Breadcrumb" className="mb-6 flex gap-2 text-sm opacity-70">
        <Link href="/" className="hover:underline">Home</Link>
        {product.category?.isVisible && <><span aria-hidden>/</span><Link href={`/c/${product.category.slug}`} className="hover:underline">{product.category.name}</Link></>}
        <span aria-hidden>/</span>
        <span className="truncate">{product.title}</span>
      </nav>
      <article className="grid items-start gap-8 md:grid-cols-2 lg:gap-14">
        <div className="mx-auto w-full min-w-0 max-w-md md:sticky md:top-28 md:max-w-none">
          {product.images.length ? (
            <Gallery title={product.title} initial={product.variants.find((v) => v.stock > 0) ?? product.variants[0]!}
              shots={product.images.map((i) => ({ id: i.id, small: mediaUrl(i.key, true), large: mediaUrl(i.key), variants: i.variants }))} />
          ) : (
            <div className="pd-photo shop-card overflow-hidden"><Garment names={[product.title, product.category?.name]} seed={product.id} className="aspect-[4/5]" /></div>
          )}
        </div>
        <div className="pd-info min-w-0">
          {product.category?.isVisible && <p className="shop-eyebrow mb-2">{product.category.name}</p>}
          <div className="pd-row flex items-start gap-3">
            <h1 className="pd-title shop-heading mr-auto min-w-0 break-words text-3xl font-semibold leading-tight sm:text-4xl">{product.title}</h1>
            <HeartButton productId={product.id} saved={saved.includes(product.id)} large className="flex-none" />
          </div>
          {product.code && <p className="mt-1 text-sm opacity-75">Product code: <span className="font-semibold">{product.code}</span></p>}
          {rated.count > 0 && <a href="#reviews" className="mt-2 inline-block hover:underline"><Stars value={rated.average} count={rated.count} /></a>}
          <VariantPicker maxQuantity={MAX_QUANTITY} optionName={product.optionName} sizeGuide={hasGuide}
            ask={profile.whatsapp && whatsappUrl(profile.whatsapp, `Hello, please tell me when "${product.title}" (${product.code}) is back in stock.`)}
            options={product.variants.map(({ id, colour, colourHex, size, extra, pricePaise, mrpPaise, stock }) => ({ id, colour, colourHex, size, extra, pricePaise, mrpPaise, stock }))}>
            <div className="mt-3">
              {profile.whatsapp && (
                <a href={whatsappUrl(profile.whatsapp, `Hello, I have a question about "${product.title}" (${product.code}).`)} target="_blank" rel="noreferrer"
                  className="ask-shop flex items-center justify-center rounded-[var(--shop-button-radius)] border border-current/20 px-4 py-2.5 text-sm font-semibold hover:border-emerald-600 hover:text-emerald-700">
                  Ask on WhatsApp
                </a>
              )}
            </div>
          </VariantPicker>
          <PincodeCheck shipping={parseShipping(store.shipping)} pincode={pincode} />

          <ul className="mt-6 space-y-2 rounded-xl bg-[var(--shop-primary)]/5 p-4 text-sm">
            <li className="flex items-center gap-3"><DeliveryIcon className="h-5 w-5 flex-none text-[var(--shop-primary)]" /> {deliveryLine(store.shipping)}</li>
            <li className="flex items-center gap-3"><CashIcon className="h-5 w-5 flex-none text-[var(--shop-primary)]" /> {paymentWords(store.payment).title}</li>
            {profile.returns && <li className="flex items-center gap-3"><SizeIcon className="h-5 w-5 flex-none text-[var(--shop-primary)]" /> <Link href="/policies/returns" className="inline-block py-0.5 underline">Returns and exchange</Link></li>}
          </ul>
          <div className="mt-4"><ShareButtons title={product.title} /></div>

          <div className="mt-6">
            {product.description && (
              <details open className={section}>
                <summary className={summary}>Description</summary>
                <p className="mt-2 whitespace-pre-line leading-relaxed opacity-80">{product.description}</p>
              </details>
            )}
            {details.length > 0 && (
              <details open className={section}>
                <summary className={summary}>Details</summary>
                <dl className="mt-2 divide-y divide-current/10 text-sm">
                  {details.map(([name, value]) => (
                    <div key={name} className="flex justify-between gap-4 py-2">
                      <dt className="capitalize opacity-75">{LABELS[name] ?? name}</dt>
                      <dd className="text-right font-medium">{value}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            )}
          </div>
        </div>
      </article>
      {hasGuide && (
        <div id="size-guide" popover="auto" aria-label="Size guide" className="shop-sheet bg-white text-stone-900 shadow-2xl">
          <div className="sticky top-0 flex items-center justify-between border-b border-stone-200 bg-white px-5 py-3">
            <h2 className="font-semibold">Size guide</h2>
            <button type="button" popoverTarget="size-guide" popoverTargetAction="hide" aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-stone-100"><CloseIcon /></button>
          </div>
          <div className="overflow-x-auto p-5">
            <table className="w-full text-left text-sm [&_td]:py-2.5 [&_td]:pr-4 [&_th]:py-2.5 [&_th]:pr-4">
              <thead className="border-b border-stone-300">
                <tr><th>Size</th>{measures.map((m) => <th key={m} className="capitalize">{m} (in)</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-stone-200 tabular-nums">
                {chart.map((row) => (
                  <tr key={row.size}><th scope="row">{row.size}</th>{measures.map((m) => <td key={m}>{row[m] ?? "-"}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <Reviews {...rated} />
      {related.length > 0 && (
        <section className="mt-16">
          <p className="shop-eyebrow">You may also like</p>
          <h2 className="shop-heading shop-title mb-6">Similar pieces</h2>
          <ProductList teaser products={related} />
        </section>
      )}
      {seen.length > 0 && (
        <section id="seen" className="mt-16">
          <p className="shop-eyebrow">Pick up where you left off</p>
          <h2 className="shop-heading shop-title mb-6">Recently viewed</h2>
          <ProductList teaser products={seen} />
        </section>
      )}
      <RememberSeen id={product.id} />
    </>
  );
}
