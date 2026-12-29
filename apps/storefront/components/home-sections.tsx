import { ArrowIcon, CashIcon, DeliveryIcon, SizeIcon, UserCheckIcon } from "@fashionos/ui";
import Link from "next/link";
import { Garment } from "./garment";
import { Slider } from "./slider";

interface Category {
  id: string;
  name: string;
  slug: string;
  _count: { products: number };
}

const pieces = (n: number) => `${n} ${n === 1 ? "piece" : "pieces"}`;

/** Text on the left, a large picture in the middle and two category cards on the right. */
export function Hero({ name, categories }: { name: string; categories: Category[] }) {
  const [first, second] = [...categories].sort((a, b) => b._count.products - a._count.products);
  const cards = [first, second].filter((c): c is Category => !!c);
  return (
    <section className="shop-band bg-gradient-to-br from-[var(--shop-primary)]/10 via-white to-[var(--shop-primary)]/15 py-4 sm:py-8 lg:py-10">
      <div className={`grid gap-4 lg:gap-6 ${cards.length ? "lg:grid-cols-[1fr_1.35fr_1fr]" : "lg:grid-cols-[1fr_1.6fr]"}`}>
        <div className="order-2 flex flex-col items-center justify-center py-6 text-center lg:order-1 lg:items-start lg:text-left">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--shop-primary)]">New arrivals</p>
          <h1 className="shop-heading mt-4 text-4xl font-bold leading-[1.1] text-stone-900 xl:text-5xl">{name}</h1>
          <p className="shop-heading mt-2 text-2xl font-semibold italic text-[var(--shop-primary)] lg:text-3xl">Style for you</p>
          <p className="mt-5 max-w-xs text-sm leading-relaxed text-stone-600">
            Choose your size and colour, and pay in cash when your order reaches you.
          </p>
          <a href="#new" className="shop-button mt-7 uppercase tracking-wide">Shop now <ArrowIcon className="h-4 w-4" /></a>
        </div>
        <div className="shop-card order-1 h-80 overflow-hidden shadow-xl shadow-[var(--shop-primary)]/10 sm:h-[26rem] lg:order-2 lg:h-[34rem]">
          <Garment names={[first?.name, "dress"]} seed="hero" className="h-full w-full [&>svg]:h-[88%]" />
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
                <Garment names={[c.name]} seed={c.id} className="w-[45%] transition-transform duration-500 group-hover:scale-105" />
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export function CategoryTiles({ categories }: { categories: Category[] }) {
  return (
    <section id="categories" className="scroll-mt-32 pt-12">
      <p className="shop-eyebrow">Collections</p>
      <h2 className="shop-heading shop-title mb-6">Shop by category</h2>
      <Slider footer={<a href="#new" className="flex items-center gap-1.5 text-sm font-medium text-[var(--shop-primary)]">View all <ArrowIcon className="h-4 w-4" /></a>}>
        {categories.map((c) => (
          <li key={c.id} className="w-56 flex-none snap-start sm:w-64 lg:w-72">
            <Link href={`/c/${c.slug}`} className="shop-card group relative block h-64 overflow-hidden sm:h-80">
              <Garment names={[c.name]} seed={c.id} className="h-full w-full !items-start pt-8 transition-transform duration-700 group-hover:scale-105 [&>svg]:h-[62%]" />
              <span className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-[color-mix(in_srgb,var(--shop-primary),black_35%)] via-[var(--shop-primary)]/70 to-transparent" />
              <span className="absolute left-4 top-4 rounded-full bg-[var(--shop-primary)] px-3 py-1.5 text-[10px] font-bold text-white">{pieces(c._count.products)}</span>
              <span className="absolute inset-x-0 bottom-0 p-5 text-white">
                <span className="block text-lg font-semibold">{c.name}</span>
                <span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-white/80">Explore now <ArrowIcon className="h-3 w-3" /></span>
              </span>
            </Link>
          </li>
        ))}
      </Slider>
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
    <section aria-label="Shopping with us" className="pt-14">
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
        {items.map(({ Icon, title, text }) => (
          <li key={title} className="shop-card flex items-center gap-3 border border-stone-100 bg-white p-4 text-stone-900 shadow-sm">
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
