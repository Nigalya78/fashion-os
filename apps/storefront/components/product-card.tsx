import { formatPaise, percentOff, variantCount, type listProducts } from "@fashionos/core";
import { ArrowIcon, BagIcon } from "@fashionos/ui";
import Link from "next/link";
import { Garment } from "./garment";
import { HeartButton } from "./heart-button";
import { Photo } from "./photo";

type Product = Awaited<ReturnType<typeof listProducts>>["products"][number];

const action = "flex w-full items-center justify-center gap-2 rounded-[var(--shop-button-radius)] px-3 py-2.5 text-xs font-semibold sm:text-sm";

export function ProductCard({ product: p, saved }: { product: Product; saved: boolean }) {
  const available = p.variants.filter((v) => v.stock > 0);
  const stock = available.reduce((sum, v) => sum + v.stock, 0);
  const several = new Set(p.variants.map((v) => v.pricePaise)).size > 1;
  // Quick add only when there is nothing to choose.
  const only = p.variants.length === 1 ? available[0] : undefined;
  const href = `/p/${p.slug}`;
  const looks = variantCount(p.variants);
  // Variants come cheapest first.
  const off = percentOff(p.variants[0]?.pricePaise ?? 0, p.variants[0]?.mrpPaise);

  return (
    <li className="shop-product group relative flex flex-col">
      <HeartButton productId={p.id} saved={saved} className="absolute right-3 top-3 z-10" />
      <Link href={href} tabIndex={-1} aria-hidden className="shop-product-media shop-card relative block overflow-hidden">
        {p.images[0] ? (
          <Photo photoKey={p.images[0].key} sizes="(min-width: 1024px) 25vw, 50vw" className="aspect-[4/5] w-full transition-transform duration-500 group-hover:scale-105" />
        ) : <Garment names={[p.title, p.category?.name]} seed={p.id} className="aspect-[4/5] transition-transform duration-500 group-hover:scale-105" />}
        {looks > 1 && (
          <span title={`${looks} variants`} className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-white/95 px-2 py-1 text-[11px] font-semibold text-stone-800 shadow">
            <svg viewBox="0 0 24 24" aria-hidden className="h-3.5 w-3.5 fill-none stroke-current" strokeWidth={2} strokeLinejoin="round">
              <path d="M12 3 3 8l9 5 9-5zM3 13l9 5 9-5" />
            </svg>
            {looks}<span className="sr-only"> variants</span>
          </span>
        )}
        {!stock && (
          <span className="absolute inset-0 flex items-center justify-center bg-white/55">
            <span className="rounded-full bg-stone-900 px-3 py-1 text-xs font-semibold text-white">Sold out</span>
          </span>
        )}
        {stock > 0 && stock <= 3 && <span className="absolute left-3 top-3 rounded-full bg-[var(--shop-primary)] px-2.5 py-1 text-[11px] font-semibold text-white">Only {stock} left</span>}
      </Link>
      <div className="shop-product-info flex flex-1 flex-col pt-3">
        {p.category && <p className="text-[11px] font-medium uppercase tracking-[0.12em] opacity-55">{p.category.name}</p>}
        <Link href={href} className="mt-1 line-clamp-2 text-sm font-semibold leading-snug hover:text-[var(--shop-primary)] sm:text-base">{p.title}</Link>
        <p className="shop-product-price mb-3 mt-1.5 flex flex-wrap items-baseline gap-x-2 font-bold tabular-nums">
          {several && <span className="-mr-1 text-sm font-normal opacity-60">From</span>}
          {p.variants[0] && formatPaise(p.variants[0].pricePaise)}
          {off > 0 && (
            <>
              <s className="text-sm font-normal opacity-50">{formatPaise(p.variants[0]!.mrpPaise!)}</s>
              <span className="whitespace-nowrap text-xs font-semibold text-emerald-700">{off}% off</span>
            </>
          )}
        </p>
        <div className="mt-auto w-full">
          {only ? (
            <form action="/cart/add" method="post">
              <input type="hidden" name="variantId" value={only.id} />
              <input type="hidden" name="quantity" value={1} />
              <button className={`${action} bg-[var(--shop-primary)] text-white hover:brightness-110`}>
                <BagIcon className="h-4 w-4" /> Add to cart
              </button>
            </form>
          ) : (
            <Link href={href} className={`${action} border border-current/20 hover:border-[var(--shop-primary)] hover:text-[var(--shop-primary)]`}>
              {stock ? "Choose options" : "View item"} <ArrowIcon className="h-4 w-4" />
            </Link>
          )}
        </div>
      </div>
    </li>
  );
}
