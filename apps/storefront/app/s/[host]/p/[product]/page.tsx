import { formatPaise, MAX_QUANTITY, mediaUrl, percentOff, type SizeRow } from "@fashionos/core";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Gallery } from "@/components/gallery";
import { Garment } from "@/components/garment";
import { getProductBySlug } from "@/lib/catalogue";
import { deliveryLine } from "@/lib/delivery";
import { getStore } from "@/lib/store";

const LABELS: Record<string, string> = { washCare: "Wash care" };
const MEASURES = ["bust", "waist", "hip", "length"] as const;

type Props = { params: Promise<{ host: string; product: string }> };

async function load(params: Props["params"]) {
  const { host, product } = await params;
  const store = await getStore(host);
  const found = await getProductBySlug(store.id, decodeURIComponent(product));
  if (!found) notFound();
  return { store, product: found };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { store, product } = await load(params);
  return { title: `${product.title} | ${store.name}`, description: product.description.slice(0, 160) || undefined };
}

export default async function ProductPage({ params }: Props) {
  const { store, product } = await load(params);
  const details = Object.entries(product.attributes as Record<string, string>).filter(([, value]) => value);
  const inStock = product.variants.find((v) => v.stock);
  const prices = new Set(product.variants.map((v) => v.pricePaise));
  const lowest = Math.min(...prices);
  const cheapest = product.variants.find((v) => v.pricePaise === lowest);
  const off = percentOff(lowest, cheapest?.mrpPaise);
  const chart = product.sizeChart as SizeRow[];
  const measures = MEASURES.filter((m) => chart.some((row) => row[m] !== undefined));

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-6 flex gap-2 text-sm opacity-70">
        <Link href="/" className="hover:underline">Home</Link>
        {product.category?.isVisible && <><span aria-hidden>/</span><Link href={`/c/${product.category.slug}`} className="hover:underline">{product.category.name}</Link></>}
        <span aria-hidden>/</span>
        <span className="truncate">{product.title}</span>
      </nav>
      <article className="grid items-start gap-8 md:grid-cols-2 lg:gap-14">
        <div className="mx-auto w-full max-w-md md:sticky md:top-28 md:max-w-none">
          {product.images.length ? (
            <Gallery title={product.title} colourOf={Object.fromEntries(product.variants.map((v) => [v.id, v.colour]))}
              shots={product.images.map((i) => ({ id: i.id, small: mediaUrl(i.key, true), large: mediaUrl(i.key), colour: i.colour }))} />
          ) : (
            <div className="shop-card overflow-hidden"><Garment names={[product.title, product.category?.name]} seed={product.id} className="aspect-[4/5]" /></div>
          )}
        </div>
        <div>
          <h1 className="shop-heading text-3xl font-semibold leading-tight sm:text-4xl">{product.title}</h1>
          <p className="mt-3 text-2xl font-semibold tabular-nums text-[var(--shop-primary)]">
            {prices.size > 1 && <span className="text-base font-normal opacity-60">From </span>}
            {formatPaise(lowest)}
            {off > 0 && (
              <>
                <s className="ml-3 text-lg font-normal text-current opacity-50">{formatPaise(cheapest!.mrpPaise!)}</s>
                <span className="ml-3 text-base text-emerald-700">{off}% off</span>
              </>
            )}
          </p>

          <form action="/cart/add" method="post" className="mt-8">
            <fieldset>
              <legend className="mb-3 text-sm font-semibold">Choose size and colour</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {product.variants.map((v) => (
                  <label key={v.id}
                    className={`flex items-center gap-3 rounded-[min(var(--shop-radius),0.75rem)] border border-current/15 bg-white px-4 py-3 text-stone-900 has-[:checked]:border-[var(--shop-primary)] has-[:checked]:ring-1 has-[:checked]:ring-[var(--shop-primary)] ${v.stock ? "cursor-pointer" : "opacity-50"}`}>
                    <input type="radio" name="variantId" value={v.id} required disabled={!v.stock}
                      defaultChecked={v.id === inStock?.id} className="accent-[var(--shop-primary)]" />
                    {v.colourHex && <span aria-hidden className="h-4 w-4 flex-none rounded-full border border-black/10" style={{ background: v.colourHex }} />}
                    <span className="flex-1 text-sm font-medium">{[v.colour, v.size].filter(Boolean).join(", ") || "Standard"}</span>
                    <span className="text-right text-sm tabular-nums">
                      {formatPaise(v.pricePaise)}
                      {!v.stock && <span className="block text-xs">Sold out</span>}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            {inStock ? (
              <div className="mt-6 flex items-end gap-3">
                <label className="text-sm font-semibold">
                  Quantity
                  <input name="quantity" type="number" min={1} max={MAX_QUANTITY} defaultValue={1} className="shop-input !w-24" />
                </label>
                <button className="shop-button flex-1">Add to cart</button>
              </div>
            ) : <p className="mt-6 text-sm font-semibold">This item is sold out.</p>}
          </form>

          {chart.length > 0 && measures.length > 0 && (
            <details className="mt-5 text-sm">
              <summary className="cursor-pointer font-semibold text-[var(--shop-primary)]">Size guide</summary>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left [&_td]:py-2 [&_td]:pr-4 [&_th]:py-2 [&_th]:pr-4">
                  <thead className="border-b border-current/20">
                    <tr><th>Size</th>{measures.map((m) => <th key={m} className="capitalize">{m} (in)</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-current/10 tabular-nums">
                    {chart.map((row) => (
                      <tr key={row.size}><th scope="row">{row.size}</th>{measures.map((m) => <td key={m}>{row[m] ?? "-"}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}

          <p className="mt-5 text-sm opacity-70">{deliveryLine(store.shipping)} · Cash on delivery</p>

          {product.description && (
            <section className="mt-8 border-t border-current/10 pt-6">
              <h2 className="text-sm font-semibold">About this item</h2>
              <p className="mt-2 whitespace-pre-line leading-relaxed opacity-80">{product.description}</p>
            </section>
          )}
          {details.length > 0 && (
            <section className="mt-6 border-t border-current/10 pt-6">
              <h2 className="text-sm font-semibold">Details</h2>
              <dl className="mt-3 divide-y divide-current/10 text-sm">
                {details.map(([name, value]) => (
                  <div key={name} className="flex justify-between gap-4 py-2">
                    <dt className="capitalize opacity-60">{LABELS[name] ?? name}</dt>
                    <dd className="text-right font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </div>
      </article>
    </>
  );
}
