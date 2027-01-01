import type { HomeWords } from "@fashionos/core";
import { ArrowIcon, CashIcon, DeliveryIcon, SizeIcon, UserCheckIcon } from "@fashionos/ui";
import Link from "next/link";
import { Garment } from "./garment";
import { Photo } from "./photo";
import type { Template } from "./shop-nav";
import { Slider } from "./slider";

interface Category {
  id: string;
  name: string;
  slug: string;
  imageKey: string;
  _count: { products: number };
}

const pieces = (n: number) => `${n} ${n === 1 ? "piece" : "pieces"}`;

/** A small label, a large title and an optional "view all" link. The template arranges them. */
export function Heading({ eyebrow, title, href, link = "View all" }: { eyebrow: string; title: string; href?: string; link?: string }) {
  return (
    <header className="shop-head">
      <div>
        <p className="shop-eyebrow">{eyebrow}</p>
        <h2 className="shop-heading shop-title">{title}</h2>
      </div>
      {href && <Link href={href} className="shop-head-link">{link} →</Link>}
    </header>
  );
}

/** The top of a shop with no banners yet, built from its name, line and a photo. */
export function Hero({ template, words, name, tagline, categories, photoKey, hasOffers }: {
  template: Template; words: HomeWords; name: string; tagline?: string; categories: Category[]; photoKey?: string; hasOffers: boolean;
}) {
  const picture = (className: string) => photoKey
    ? <Photo photoKey={photoKey} alt="" eager sizes="(min-width: 1024px) 50vw, 100vw" className={`object-cover object-top ${className}`} />
    : <Garment names={[categories[0]?.name, "dress"]} seed="hero" className={`[&>svg]:h-[88%] ${className}`} />;
  // The seller's own words first; otherwise ones made from the shop's name and tagline.
  const line = tagline || "Style for you";
  const button = words.heroButton || "Shop now";
  const label = words.heroLabel || { modern: "New season", classic: "The new collection", soft: "Just arrived ✦" }[template];
  const heading = words.heroHeading || (template === "soft" ? line : name);
  const text = words.heroText || (template === "soft" ? `Fresh picks from ${name}. Choose your size and colour, and pay in cash at your door.` : line);
  const shop = <Link href="/shop" className="shop-button">{button} <ArrowIcon className="h-4 w-4" /></Link>;
  const offers = hasOffers && (
    <Link href="/shop?offer=1" className="inline-flex items-center justify-center rounded-[var(--shop-button-radius)] border border-current px-7 py-3 text-sm font-bold">
      See offers
    </Link>
  );

  if (template === "classic") {
    return (
      <section className="pt-4 sm:pt-6">
        <div className="relative">
          <div className="h-[24rem] overflow-hidden sm:h-[30rem] lg:h-[36rem]">{picture("h-full w-full")}</div>
          {/* The words sit on their own card, so any photo stays readable behind them. */}
          <div className="relative mx-4 -mt-24 bg-white px-6 py-8 text-center text-stone-900 shadow-xl sm:mx-auto sm:max-w-xl sm:px-12 lg:absolute lg:inset-x-0 lg:bottom-10 lg:mt-0">
            <span aria-hidden className="pointer-events-none absolute inset-2 border border-[var(--shop-primary)]/30" />
            <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-[var(--shop-primary)]">{label}</p>
            <h1 className="shop-heading mt-3 text-4xl font-bold leading-none [overflow-wrap:anywhere] sm:text-5xl">{heading}</h1>
            <p className="shop-heading mt-2 text-xl italic text-stone-600">{text}</p>
            <div className="relative mt-6">{shop}</div>
          </div>
        </div>
      </section>
    );
  }

  if (template === "soft") {
    return (
      <section className="pt-3 sm:pt-4">
        <div className="grid items-center gap-6 overflow-hidden rounded-[2rem] bg-[color-mix(in_srgb,var(--shop-primary)_14%,white)] p-5 text-stone-900 sm:rounded-[2.5rem] sm:p-10 md:grid-cols-2 lg:p-14">
          <div className="order-2 text-center md:order-1 md:text-left">
            <p className="inline-block rounded-full bg-white px-4 py-1.5 text-xs font-bold text-[var(--shop-primary)]">{label}</p>
            <h1 className="shop-heading mt-4 text-4xl font-extrabold leading-[1.05] [overflow-wrap:anywhere] lg:text-6xl">{heading}</h1>
            <p className="mt-4 text-sm leading-relaxed text-stone-600 sm:text-base">{text}</p>
            <div className="mt-6 flex flex-wrap justify-center gap-3 text-[var(--shop-primary)] md:justify-start">{shop}{offers}</div>
          </div>
          {/* An arched window onto the photo. */}
          <div className="order-1 mx-auto h-72 w-full max-w-sm overflow-hidden rounded-b-[2rem] rounded-t-full border-8 border-white sm:h-96 md:order-2 lg:h-[30rem] lg:max-w-md">
            {picture("h-full w-full")}
          </div>
        </div>
      </section>
    );
  }

  // The photo fills the page and the words sit at its foot.
  return (
    <section className="shop-band !px-0">
      <div className="shop-hero relative flex min-h-[34rem] items-end overflow-hidden bg-[var(--shop-primary)] pt-10 text-white sm:min-h-[38rem] lg:min-h-[44rem]">
        {!photoKey && (
          // No picture yet: a drawing fills the side the words leave empty.
          <div aria-hidden className="absolute inset-y-0 right-0 hidden w-1/2 items-center justify-center opacity-90 md:flex">
            <Garment names={[categories[0]?.name, "dress"]} seed="hero" className="h-4/5 w-3/5 rounded-t-full [&>svg]:h-[85%]" />
          </div>
        )}
        {photoKey && (
          <>
            <Photo photoKey={photoKey} alt="" eager sizes="100vw" className="absolute inset-0 h-full w-full object-cover object-top" />
            <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
          </>
        )}
        <div className="shop-container relative pb-10 sm:pb-16">
          <p className="text-xs font-medium uppercase tracking-[0.35em] text-white/85">{label}</p>
          <h1 className="shop-heading mt-3 max-w-3xl text-5xl font-medium leading-[1.02] [overflow-wrap:anywhere] sm:text-7xl">{heading}</h1>
          <p className="mt-4 max-w-md text-base text-white/85 sm:text-lg">{text}</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/shop" className="inline-flex items-center gap-2 rounded-[var(--shop-button-radius)] bg-white px-8 py-3.5 text-[13px] font-semibold uppercase tracking-[0.1em] text-stone-900">
              {button} <ArrowIcon className="h-4 w-4" />
            </Link>
            {offers}
          </div>
        </div>
      </div>
    </section>
  );
}

/** A category's picture, or a drawing until the seller adds one. */
const Picture = ({ c, className, sizes }: { c: Category; className: string; sizes: string }) => (
  <span className="block overflow-hidden">
    {c.imageKey ? <Photo photoKey={c.imageKey} sizes={sizes} className={`object-cover transition-transform duration-500 group-hover:scale-105 ${className}`} />
      : <Garment names={[c.name]} seed={c.id} className={`transition-transform duration-500 group-hover:scale-105 ${className}`} />}
  </span>
);

/** Modern: one large picture beside smaller ones, the names on small white labels. */
function Mosaic({ categories }: { categories: Category[] }) {
  // Only counts that fill whole rows: one large tile and four or eight small ones.
  const shown = categories.length >= 9 ? 9 : categories.length >= 5 ? 5 : categories.length;
  const mosaic = shown >= 5;
  const rest = categories.slice(shown);
  return (
    <>
      <ul className={`grid grid-cols-2 gap-2 sm:gap-4 ${mosaic ? "md:grid-cols-4" : ["", "md:grid-cols-2", "md:grid-cols-2", "md:grid-cols-3", "md:grid-cols-4"][shown]}`}>
        {categories.slice(0, shown).map((c, i) => {
          const large = mosaic && i === 0;
          return (
            <li key={c.id} className={large ? "col-span-2 row-span-2" : shown === 1 ? "col-span-2" : ""}>
              <Link href={`/c/${c.slug}`} className="group relative block h-full overflow-hidden rounded-[2px]">
                {c.imageKey
                  ? <Photo photoKey={c.imageKey} sizes={large ? "(min-width: 768px) 50vw, 100vw" : "(min-width: 768px) 25vw, 50vw"}
                      className={`h-full w-full object-cover transition-transform duration-700 group-hover:scale-105 ${large ? "aspect-[4/5] md:aspect-auto" : "aspect-[3/4]"}`} />
                  : <Garment names={[c.name]} seed={c.id} className={`h-full w-full transition-transform duration-700 group-hover:scale-105 ${large ? "aspect-[4/5] md:aspect-auto" : "aspect-[3/4]"}`} />}
                <span className="absolute bottom-2 left-2 max-w-[calc(100%-1rem)] bg-white px-3 py-2 text-stone-900 sm:bottom-4 sm:left-4 sm:px-5 sm:py-3">
                  <span className={`shop-heading block truncate font-medium uppercase tracking-wide ${large ? "text-base sm:text-2xl" : "text-sm sm:text-base"}`}>{c.name}</span>
                  <span className="block text-xs text-stone-500">{pieces(c._count.products)}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {rest.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-2">
          {rest.map((c) => (
            <li key={c.id}><Link href={`/c/${c.slug}`} className="block rounded-full border border-current/20 px-4 py-2 text-sm hover:border-[var(--shop-primary)]">{c.name}</Link></li>
          ))}
        </ul>
      )}
    </>
  );
}

export function CategoryTiles({ template, categories, label, title }: {
  template: Template; categories: Category[]; label: string; title: string;
}) {
  // A grid while they fit one row, a slider beyond that.
  const most = { modern: 0, classic: 5, soft: 7 }[template];
  const few = categories.length <= most;
  const width = { modern: "", classic: "w-40 sm:w-56", soft: "w-28 sm:w-40" }[template];

  const tiles = categories.map((c) => (
    <li key={c.id} className={few ? width : `${width} flex-none snap-start`}>
      {template === "classic" && (
        <Link href={`/c/${c.slug}`} className="group block text-center">
          <span className="block overflow-hidden rounded-t-full border border-[var(--shop-primary)]/40 p-1.5">
            <span className="block overflow-hidden rounded-t-full"><Picture c={c} sizes="224px" className="aspect-[3/4] w-full" /></span>
          </span>
          <span className="shop-heading mt-3 block truncate text-xl font-semibold group-hover:text-[var(--shop-primary)]">{c.name}</span>
          <span className="block text-[11px] uppercase tracking-[0.2em] opacity-75">{pieces(c._count.products)}</span>
        </Link>
      )}
      {template === "soft" && (
        <Link href={`/c/${c.slug}`} className="group block text-center">
          <span className="block overflow-hidden rounded-full border-4 border-white shadow-md group-hover:border-[var(--shop-primary)]/50">
            <span className="block overflow-hidden rounded-full"><Picture c={c} sizes="160px" className="aspect-square w-full" /></span>
          </span>
          <span className="shop-heading mt-2.5 block truncate text-sm font-extrabold sm:text-base">{c.name}</span>
          <span className="block text-xs opacity-75">{pieces(c._count.products)}</span>
        </Link>
      )}
    </li>
  ));

  return (
    <section id="categories" className="scroll-mt-32 pt-14">
      <Heading eyebrow={label || { modern: "Categories", classic: "Collections", soft: "Find your style" }[template]}
        title={title || (template === "soft" ? "What are you looking for?" : "Shop by category")} />
      {template === "modern" ? <Mosaic categories={categories} /> : few ? <ul className="flex flex-wrap justify-center gap-4 sm:gap-6">{tiles}</ul> : <Slider>{tiles}</Slider>}
    </section>
  );
}

const pointIcons = [DeliveryIcon, CashIcon, SizeIcon, UserCheckIcon];

export function Assurances({ template, points }: { template: Template; points: { title: string; text: string }[] }) {
  const look = {
    modern: { list: "gap-y-2 border-b border-current/15 pb-3", item: "lg:justify-center", icon: "" },
    classic: { list: "gap-y-4 border-y border-[var(--shop-primary)]/25 py-4", item: "", icon: "rounded-full border border-[var(--shop-primary)]/40" },
    soft: { list: "gap-3", item: "rounded-3xl bg-white shadow-sm", icon: "rounded-full bg-[var(--shop-primary)]/10" },
  }[template];
  return (
    <section aria-label="Shopping with us" className="pt-8">
      <ul className={`grid grid-cols-2 lg:grid-cols-4 ${look.list}`}>
        {points.map(({ title, text }, i) => {
          const Icon = pointIcons[i]!;
          return (
          <li key={i} className={`flex flex-col items-center gap-2 p-3 text-center sm:flex-row sm:gap-3 sm:p-4 sm:text-left ${look.item} ${{ modern: "", classic: "lg:justify-center", soft: "text-stone-900" }[template]}`}>
            <span className={`flex h-11 w-11 flex-none items-center justify-center text-[var(--shop-primary)] ${look.icon}`}><Icon /></span>
            <span>
              <span className="block text-sm font-bold">{title}</span>
              <span className="block text-xs opacity-75">{text}</span>
            </span>
          </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Boxes that open the shop at a price limit. */
export function PriceTiles({ template, steps }: { template: Template; steps: number[] }) {
  const look = {
    modern: "border border-current/20",
    classic: "border-4 border-double border-[var(--shop-primary)]/40",
    soft: "rounded-[2rem] bg-white text-stone-900 shadow-sm",
  }[template];
  return (
    <section className="pt-14">
      <Heading eyebrow="Your budget" title="Shop by price" />
      <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:flex">
        {steps.map((rupees) => (
          <li key={rupees} className="md:flex-1">
            <Link href={`/shop?max=${rupees}&sort=price-low`} className={`block px-4 py-7 text-center hover:border-[var(--shop-primary)] ${look}`}>
              <span className="block text-xs uppercase tracking-[0.2em] opacity-75">Under</span>
              <span className="shop-heading mt-1 block text-3xl font-semibold text-[var(--shop-primary)]">₹{rupees.toLocaleString("en-IN")}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** For shoppers who would rather ask than browse. */
export function HelpBand({ template, whatsapp, phone }: { template: Template; whatsapp: string; phone: string }) {
  const look = {
    modern: "border-y border-current/15",
    classic: "border-y border-[var(--shop-primary)]/25",
    soft: "rounded-[2rem] bg-[var(--shop-primary)]/10 sm:rounded-[2.5rem]",
  }[template];
  return (
    <section className={`mt-14 flex flex-col items-center gap-4 px-6 py-8 text-center md:flex-row md:justify-between md:text-left ${look}`}>
      <div>
        <h2 className="shop-heading text-2xl font-semibold">Need help choosing?</h2>
        <p className="mt-1 text-sm opacity-70">Ask us about sizes, colours and delivery.</p>
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        {whatsapp && <a href={whatsapp} target="_blank" rel="noreferrer" className="shop-button !bg-emerald-700">Chat on WhatsApp</a>}
        {phone && <a href={`tel:${phone}`} className="shop-button">Call {phone}</a>}
      </div>
    </section>
  );
}
