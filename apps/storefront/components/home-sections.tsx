import { ArrowIcon, CashIcon, DeliveryIcon, SizeIcon, UserCheckIcon } from "@fashionos/ui";
import Link from "next/link";

interface Category {
  id: string;
  name: string;
  slug: string;
  _count: { products: number };
}

const pieces = (n: number) => `${n} ${n === 1 ? "piece" : "pieces"}`;
const initial = (text: string) => Array.from(text)[0];

export function Hero({ name, categories, delivery }: { name: string; categories: Category[]; delivery: string }) {
  const panels = [categories[0]?.name ?? name, categories[1]?.name ?? "New", categories[2]?.name ?? "Style"];
  return (
    <section className="shop-band grid items-center gap-10 bg-[var(--shop-primary)]/[0.07] py-12 md:grid-cols-[1fr_1.1fr] md:py-20">
      <div>
        <p className="shop-eyebrow">Welcome to {name}</p>
        <h1 className="shop-heading mt-5 text-5xl font-semibold leading-[1.05] sm:text-6xl">Find your next favourite.</h1>
        <p className="mt-5 max-w-md leading-relaxed opacity-75">
          Browse the latest pieces, choose your size and colour, and pay when your order reaches you.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-x-7 gap-y-4">
          <a href="#new" className="shop-button">Shop new arrivals <ArrowIcon className="h-4 w-4" /></a>
          {categories.length > 0 && (
            <a href="#categories" className="border-b border-current pb-0.5 text-sm font-semibold">Shop by category</a>
          )}
        </div>
        <p className="mt-8 flex items-center gap-2 text-sm opacity-75"><DeliveryIcon className="h-4 w-4 text-[var(--shop-primary)]" /> {delivery}</p>
      </div>
      {/* Stands in for a banner photo until owners can upload one. */}
      <div aria-hidden className="grid h-72 grid-cols-3 items-end gap-3 sm:h-[26rem] sm:gap-4">
        {panels.map((label, i) => (
          <div key={i} className={`shop-swatch !rounded-t-full !bg-white ${["h-[82%]", "h-full", "h-[70%]"][i]}`}>
            <span className="shop-heading text-5xl sm:text-7xl">{initial(label)}</span>
          </div>
        ))}
      </div>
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
    <section aria-label="Shopping with us" className="shop-band border-b border-current/10 bg-white py-6 text-stone-900">
      <ul className="grid grid-cols-2 gap-5 lg:grid-cols-4">
        {items.map(({ Icon, title, text }) => (
          <li key={title} className="flex items-start gap-3">
            <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-[var(--shop-primary)]/10 text-[var(--shop-primary)]"><Icon /></span>
            <span>
              <span className="block text-sm font-semibold">{title}</span>
              <span className="block text-xs leading-relaxed text-stone-500">{text}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function CategoryTiles({ categories }: { categories: Category[] }) {
  return (
    <section id="categories" className="scroll-mt-32 pt-16">
      <p className="shop-eyebrow">Find your style</p>
      <h2 className="shop-heading shop-title">Shop by category</h2>
      <ul className="mt-7 flex snap-x gap-4 overflow-x-auto pb-3">
        {categories.map((c) => (
          <li key={c.id} className="w-56 flex-none snap-start sm:w-64">
            <Link href={`/c/${c.slug}`} className="group relative block aspect-[4/5] overflow-hidden rounded-[min(var(--shop-radius),1rem)] bg-[var(--shop-primary)] text-white">
              <span aria-hidden className="shop-heading absolute inset-0 flex items-center justify-center text-8xl text-white/30 transition-transform duration-500 group-hover:scale-110">
                {initial(c.name)}
              </span>
              <span aria-hidden className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full border border-white/40 bg-white/10">
                <ArrowIcon className="h-4 w-4 -rotate-45" />
              </span>
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-5 pt-14">
                <span className="block text-lg font-semibold">{c.name}</span>
                <span className="block text-xs text-white/80">{pieces(c._count.products)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Two banners for the categories with the most to show. */
export function Spotlights({ categories }: { categories: Category[] }) {
  const [first, second] = [...categories].sort((a, b) => b._count.products - a._count.products);
  if (!second?._count.products) return null;
  return (
    <section aria-label="Featured categories" className="grid gap-5 pt-16 md:grid-cols-2">
      {[first!, second].map((c, i) => (
        <div key={c.id} className={`relative overflow-hidden rounded-[min(var(--shop-radius),1rem)] p-8 sm:p-10 ${i ? "bg-[var(--shop-primary)]/10" : "bg-[var(--shop-primary)] text-white"}`}>
          <span aria-hidden className={`shop-heading absolute -bottom-10 right-4 text-[11rem] leading-none ${i ? "text-[var(--shop-primary)]/15" : "text-white/15"}`}>
            {initial(c.name)}
          </span>
          <p className="relative text-[11px] font-bold uppercase tracking-[0.2em] opacity-75">{pieces(c._count.products)} to explore</p>
          <h2 className="shop-heading relative mt-3 text-3xl font-semibold">{c.name}</h2>
          <Link href={`/c/${c.slug}`} className={`relative mt-6 inline-flex items-center gap-2 rounded-[var(--shop-radius)] px-6 py-2.5 text-sm font-semibold ${i ? "border border-current" : "bg-white text-[var(--shop-primary)]"}`}>
            Shop {c.name} <ArrowIcon className="h-4 w-4" />
          </Link>
        </div>
      ))}
    </section>
  );
}

export function HowItWorks() {
  const steps = [
    ["Choose", "Pick your pieces in the size and colour you want."],
    ["Order", "Add your delivery address. No account or online payment needed."],
    ["Pay on arrival", "Pay the shop in cash when your parcel reaches you."],
  ];
  return (
    <section className="pt-16">
      <p className="shop-eyebrow">The details</p>
      <h2 className="shop-heading shop-title">How ordering works</h2>
      <ol className="mt-7 grid gap-4 md:grid-cols-3">
        {steps.map(([title, text], i) => (
          <li key={title} className="shop-panel flex gap-4 text-stone-900">
            <span className="shop-heading flex h-10 w-10 flex-none items-center justify-center rounded-full bg-[var(--shop-primary)] font-semibold text-white">{i + 1}</span>
            <span>
              <span className="block font-semibold">{title}</span>
              <span className="mt-1 block text-sm leading-relaxed text-stone-500">{text}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
