import { ArrowIcon, CashIcon, DeliveryIcon, SizeIcon, UserCheckIcon } from "@fashionos/ui";
import Link from "next/link";
import { Garment } from "./garment";
import { Photo } from "./photo";
import { Slider } from "./slider";

interface Category {
  id: string;
  name: string;
  slug: string;
  imageKey: string;
  _count: { products: number };
}

const pieces = (n: number) => `${n} ${n === 1 ? "piece" : "pieces"}`;

/** Text on the left, a large picture in the middle and two category cards on the right. */
export function Hero({ name, tagline, categories, photoKey }: { name: string; tagline?: string; categories: Category[]; photoKey?: string }) {
  const [first, second] = [...categories].sort((a, b) => b._count.products - a._count.products);
  const cards = [first, second].filter((c): c is Category => !!c);
  return (
    <section className="shop-band bg-gradient-to-br from-[var(--shop-primary)]/10 via-white to-[var(--shop-primary)]/15 py-4 sm:py-8 lg:py-10">
      <div className={`grid gap-4 lg:gap-6 ${cards.length ? "lg:grid-cols-[1fr_1.35fr_1fr]" : "lg:grid-cols-[1fr_1.6fr]"}`}>
        <div className="order-2 flex flex-col items-center justify-center py-6 text-center lg:order-1 lg:items-start lg:text-left">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--shop-primary)]">New arrivals</p>
          <h1 className="shop-heading mt-4 text-4xl font-bold leading-[1.1] text-stone-900 xl:text-5xl">{name}</h1>
          <p className="shop-heading mt-2 text-2xl font-semibold italic text-[var(--shop-primary)] lg:text-3xl">{tagline || "Style for you"}</p>
          <p className="mt-5 max-w-xs text-sm leading-relaxed text-stone-600">
            Choose your size and colour, and pay in cash when your order reaches you.
          </p>
          <Link href="/shop" className="shop-button mt-7 uppercase tracking-wide">Shop now <ArrowIcon className="h-4 w-4" /></Link>
        </div>
        <div className="shop-card order-1 h-72 overflow-hidden shadow-xl shadow-[var(--shop-primary)]/10 sm:h-96 lg:order-2 lg:h-[30rem]">
          {photoKey ? <Photo photoKey={photoKey} alt="" eager sizes="(min-width: 1024px) 40vw, 100vw" className="h-full w-full object-top" />
            : <Garment names={[first?.name, "dress"]} seed="hero" className="h-full w-full [&>svg]:h-[88%]" />}
        </div>
        {cards.length > 0 && (
          <div className="order-3 hidden flex-col gap-6 lg:flex">
            {cards.map((c, i) => (
              <Link key={c.id} href={`/c/${c.slug}`} className="shop-card group flex flex-1 overflow-hidden bg-white shadow-md transition-shadow hover:shadow-xl">
                <span className="flex w-[55%] flex-col justify-center p-6 xl:p-7">
                  <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-[var(--shop-primary)]">{i ? "Also popular" : "Trending now"}</span>
                  <span className="shop-heading mt-1.5 text-2xl font-semibold text-stone-900">{c.name}</span>
                  <span className="text-xs text-stone-500">{pieces(c._count.products)}</span>
                  <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[var(--shop-primary)]">Explore now <ArrowIcon className="h-3 w-3" /></span>
                </span>
                {c.imageKey ? <Photo photoKey={c.imageKey} sizes="200px" className="w-[45%] transition-transform duration-500 group-hover:scale-105" />
                  : <Garment names={[c.name]} seed={c.id} className="w-[45%] transition-transform duration-500 group-hover:scale-105" />}
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/** A grid while the categories fit one row, a slider beyond that. */
export function CategoryTiles({ categories }: { categories: Category[] }) {
  const few = categories.length <= 4;
  const tiles = categories.map((c) => (
    <li key={c.id} className={few ? "" : "w-52 flex-none snap-start sm:w-64"}>
      <Link href={`/c/${c.slug}`} className="shop-card group block h-full overflow-hidden border border-stone-100 bg-white text-stone-900 shadow-sm transition-shadow hover:shadow-xl">
        <span className="block overflow-hidden">
          {c.imageKey ? <Photo photoKey={c.imageKey} sizes="(min-width: 1024px) 25vw, 50vw" className="aspect-[4/5] w-full transition-transform duration-500 group-hover:scale-105 sm:aspect-square" />
            : <Garment names={[c.name]} seed={c.id} className="aspect-[4/5] w-full transition-transform duration-500 group-hover:scale-105 sm:aspect-square" />}
        </span>
        <span className="flex items-center justify-between gap-3 p-4">
          <span className="min-w-0">
            <span className="shop-heading block truncate text-lg font-semibold">{c.name}</span>
            <span className="block text-xs text-stone-500">{pieces(c._count.products)}</span>
          </span>
          <span className="hidden h-9 w-9 flex-none items-center justify-center rounded-full bg-[var(--shop-primary)]/10 text-[var(--shop-primary)] group-hover:bg-[var(--shop-primary)] group-hover:text-white sm:flex">
            <ArrowIcon className="h-4 w-4" />
          </span>
        </span>
      </Link>
    </li>
  ));
  return (
    <section id="categories" className="scroll-mt-32 pt-14">
      <p className="shop-eyebrow">Collections</p>
      <h2 className="shop-heading shop-title mb-6">Shop by category</h2>
      {few ? <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">{tiles}</ul> : <Slider>{tiles}</Slider>}
    </section>
  );
}

export function Assurances({ delivery }: { delivery: string }) {
  const items = [
    { Icon: DeliveryIcon, title: "Delivery", text: delivery },
    { Icon: CashIcon, title: "Cash on delivery", text: "Pay when it arrives" },
    { Icon: SizeIcon, title: "Sizes and colours", text: "Sold-out options are marked" },
    { Icon: UserCheckIcon, title: "Quick checkout", text: "No account needed" },
  ];
  return (
    <section aria-label="Shopping with us" className="pt-8">
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {items.map(({ Icon, title, text }) => (
          <li key={title} className="shop-card flex flex-col items-center gap-2 border border-stone-100 bg-white p-3 text-center sm:flex-row sm:gap-3 sm:p-4 sm:text-left text-stone-900 shadow-sm">
            <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-[var(--shop-primary)]/10 text-[var(--shop-primary)]"><Icon /></span>
            <span>
              <span className="block text-sm font-bold">{title}</span>
              <span className="block text-xs text-stone-500">{text}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
