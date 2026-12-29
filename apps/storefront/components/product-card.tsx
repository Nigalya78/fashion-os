import { formatPaise, type listProducts } from "@fashionos/core";
import { ArrowIcon, BagIcon } from "@fashionos/ui";
import Link from "next/link";

type Product = Awaited<ReturnType<typeof listProducts>>["products"][number];

const action = "flex w-full items-center justify-center gap-2 rounded-[min(var(--shop-radius),999px)] px-3 py-2.5 text-xs font-semibold sm:text-sm";

export function ProductCard({ product: p }: { product: Product }) {
  const available = p.variants.filter((v) => v.stock > 0);
  const stock = available.reduce((sum, v) => sum + v.stock, 0);
  const several = new Set(p.variants.map((v) => v.pricePaise)).size > 1;
  // Quick add only when there is nothing to choose.
  const only = p.variants.length === 1 ? available[0] : undefined;
  const href = `/p/${p.slug}`;

  return (
    <li className="group flex flex-col overflow-hidden rounded-[min(var(--shop-radius),1rem)] border border-stone-200 bg-white text-stone-900 transition-shadow hover:shadow-lg">
      <Link href={href} tabIndex={-1} aria-hidden className="relative block">
        <div className="shop-swatch aspect-[4/5] !rounded-none">
          <span className="shop-heading text-6xl transition-transform duration-500 group-hover:scale-110">{Array.from(p.title)[0]}</span>
        </div>
        {!stock && <span className="absolute left-3 top-3 rounded-full bg-stone-900 px-2.5 py-1 text-[11px] font-semibold text-white">Sold out</span>}
        {stock > 0 && stock <= 3 && <span className="absolute left-3 top-3 rounded-full bg-[var(--shop-primary)] px-2.5 py-1 text-[11px] font-semibold text-white">Only {stock} left</span>}
      </Link>
      <div className="flex flex-1 flex-col p-3 sm:p-4">
        {p.category && <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-stone-500">{p.category.name}</p>}
        <Link href={href} className="mt-1 line-clamp-2 font-medium leading-snug hover:text-[var(--shop-primary)]">{p.title}</Link>
        <p className="mb-3 mt-2 font-semibold tabular-nums">
          {several && <span className="text-sm font-normal text-stone-500">From </span>}
          {p.variants[0] && formatPaise(p.variants[0].pricePaise)}
        </p>
        <div className="mt-auto">
          {only ? (
            <form action="/cart/add" method="post">
              <input type="hidden" name="variantId" value={only.id} />
              <input type="hidden" name="quantity" value={1} />
              <button className={`${action} bg-[var(--shop-primary)] text-white hover:brightness-110`}>
                <BagIcon className="h-4 w-4" /> Add to cart
              </button>
            </form>
          ) : (
            <Link href={href} className={`${action} border border-stone-300 hover:border-[var(--shop-primary)] hover:text-[var(--shop-primary)]`}>
              {stock ? "Choose options" : "View item"} <ArrowIcon className="h-4 w-4" />
            </Link>
          )}
        </div>
      </div>
    </li>
  );
}
