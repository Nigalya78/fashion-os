"use client";

import { ArrowIcon, BagIcon, CloseIcon, MenuIcon, SearchIcon } from "@fashionos/ui";
import Link from "next/link";
import { useSelectedLayoutSegments } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Garment } from "./garment";

interface Category { id: string; slug: string; name: string; count: number; image: string }

export type Template = "modern" | "classic" | "soft";

interface Props {
  template: Template; storeName: string; logo: string; categories: Category[]; items: number; saved: number;
  offers: boolean; arrivals: boolean; phone: string; whatsapp: string;
}

const pieces = (n: number) => `${n} ${n === 1 ? "piece" : "pieces"}`;
const iconButton = "relative flex h-10 w-10 flex-none items-center justify-center rounded-[var(--shop-button-radius)] hover:bg-[var(--shop-primary)]/10 hover:text-[var(--shop-primary)]";

function SearchForm({ template, autoFocus = false }: { template: Template; autoFocus?: boolean }) {
  const look = {
    modern: "rounded-full border-transparent bg-stone-100 px-4 py-2.5 focus-within:border-[var(--shop-primary)] focus-within:bg-white",
    classic: "border-x-0 border-t-0 border-stone-300 py-2 focus-within:border-[var(--shop-primary)]",
    soft: "rounded-full border-[var(--shop-primary)]/20 bg-[var(--shop-primary)]/5 px-4 py-2.5 focus-within:border-[var(--shop-primary)]",
  }[template];
  return (
    // A plain form, so search works before the page's script has loaded.
    <form action="/shop" role="search" className={`flex w-full items-center gap-2 border ${look}`}>
      <SearchIcon className="h-4 w-4 flex-none text-[var(--shop-primary)]" />
      <input type="search" name="q" required maxLength={60} autoFocus={autoFocus} aria-label="Search products" placeholder="Search name or code"
        className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
      <button className="sr-only">Search</button>
    </form>
  );
}

const Count = ({ value }: { value: number }) => value > 0 && (
  <span aria-hidden className="absolute right-0 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--shop-primary)] px-1 text-[10px] font-bold text-white">
    {value > 99 ? "99+" : value}
  </span>
);

const Heart = () => (
  <svg viewBox="0 0 24 24" aria-hidden className="h-6 w-6 fill-none stroke-current" strokeWidth={1.7}>
    <path d="M12 20s-8-4.6-8-10.4A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8 2.6C20 15.4 12 20 12 20z" />
  </svg>
);

const Thumb = ({ c, className }: { c: Category; className: string }) => c.image
  ? <img src={c.image} alt="" loading="lazy" className={`flex-none object-cover ${className}`} />
  : <Garment names={[c.name]} seed={c.id} className={`flex-none ${className}`} />;

/** One header for each template, with the same search, menu, wishlist and cart. */
export function ShopNav({ template, storeName, logo, categories, items, saved, offers, arrivals, phone, whatsapp }: Props) {
  // Route segments, not the pathname: the proxy rewrite makes the server's path differ from the browser's.
  const [section, slug] = useSelectedLayoutSegments();
  const [open, setOpen] = useState<"menu" | "categories" | "search" | null>(null);
  const header = useRef<HTMLDivElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const toggle = (panel: NonNullable<typeof open>) => setOpen(open === panel ? null : panel);
  const close = () => setOpen(null);

  // Close whatever is open after moving to another page, on Escape and on an outside click.
  useEffect(() => setOpen(null), [section, slug]);
  useEffect(() => {
    // A real dialog keeps the keyboard inside it and the page behind it out of reach.
    if (open === "menu") drawer.current?.showModal();
    else drawer.current?.close();
    if (!open) return;
    const key = (event: KeyboardEvent) => event.key === "Escape" && setOpen(null);
    const press = (event: PointerEvent) => !header.current?.contains(event.target as Node) && setOpen(null);
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", press);
    // The phone menu is hidden on wide screens, but while open it would still lock the page.
    const wide = window.matchMedia("(min-width: 64rem)");
    const widened = () => wide.matches && setOpen((now) => (now === "menu" ? null : now));
    wide.addEventListener("change", widened);
    return () => {
      wide.removeEventListener("change", widened);
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", press);
    };
  }, [open]);

  const home = section === undefined;
  const currentCategory = section === "c" && slug ? decodeURIComponent(slug) : "";
  const current = (active: boolean) => (active ? ("page" as const) : undefined);
  const link = (active: boolean) => {
    const base = "flex items-center gap-1 whitespace-nowrap";
    if (template === "soft") return `${base} rounded-full px-4 py-2 text-sm font-bold ${active ? "bg-[var(--shop-primary)] text-white" : "hover:bg-[var(--shop-primary)]/10"}`;
    const line = active ? "border-[var(--shop-primary)] text-[var(--shop-primary)]" : "border-transparent hover:text-[var(--shop-primary)]";
    if (template === "classic") return `${base} border-b py-3 text-xs font-medium uppercase tracking-[0.2em] ${line}`;
    return `${base} border-b py-1.5 text-[13px] font-medium uppercase tracking-[0.12em] ${line}`;
  };

  const links = (
    <nav aria-label="Main" className={`flex items-center ${{ modern: "gap-7", classic: "gap-10", soft: "gap-1" }[template]}`}>
      {template !== "soft" && <Link href="/" className={link(home)} aria-current={current(home)}>Home</Link>}
      <Link href="/shop" className={link(section === "shop")} aria-current={current(section === "shop")}>Shop all</Link>
      {arrivals && <Link href="/#new" className={link(false)}>New in</Link>}
      {offers && <Link href="/shop?offer=1" className={`${link(false)} !text-red-600`}>Offers</Link>}
      {categories.length > 0 && (
        <button type="button" onClick={() => toggle("categories")} aria-expanded={open === "categories"} className={link(section === "c")}>
          Categories <ArrowIcon className={`h-3 w-3 transition-transform ${open === "categories" ? "-rotate-90" : "rotate-90"}`} />
        </button>
      )}
      {categories.slice(0, template === "classic" ? 3 : 2).map((c) => (
        <Link key={c.id} href={`/c/${c.slug}`} className={`${link(currentCategory === c.slug)} max-xl:hidden`} aria-current={current(currentCategory === c.slug)}>
          {c.name}
        </Link>
      ))}
    </nav>
  );

  const name = (
    <Link href="/" className={`flex min-w-0 items-center gap-2.5 text-[var(--shop-primary)] ${template === "classic" ? "justify-center" : ""}`}>
      {logo && <img src={logo} alt="" className={`h-10 w-10 flex-none object-cover ${template === "modern" ? "rounded-md" : "rounded-full"}`} />}
      <span className={`shop-heading truncate ${{
        modern: "text-xl font-semibold uppercase !tracking-[0.06em] text-stone-900 sm:text-2xl",
        classic: "text-xl font-bold uppercase !tracking-[0.12em] sm:text-3xl",
        soft: "text-lg font-extrabold sm:text-2xl",
      }[template]}`}>{storeName}</span>
    </Link>
  );

  const menuButton = (
    <button type="button" onClick={() => toggle("menu")} aria-label="Menu" aria-expanded={open === "menu"} className={`${iconButton} lg:hidden`}>
      <MenuIcon />
    </button>
  );
  const searchButton = (className: string) => (
    <button type="button" onClick={() => toggle("search")} aria-label="Search" aria-expanded={open === "search"} className={`${iconButton} ${className}`}>
      <SearchIcon />
    </button>
  );
  const actions = (
    <>
      <Link href="/wishlist" aria-label={`Wishlist, ${saved} items`} className={`${iconButton} max-sm:hidden`}><Heart /><Count value={saved} /></Link>
      <Link href="/cart" aria-label={`Cart, ${items} items`} className={iconButton}><BagIcon className="h-6 w-6" /><Count value={items} /></Link>
    </>
  );

  return (
    <div ref={header} className="relative">
      {template === "modern" && (
        <>
          <div className="shop-container flex h-[4.5rem] items-center gap-2 lg:gap-10">
            {menuButton}
            {name}
            <div className="mx-auto hidden w-full max-w-xl lg:block"><SearchForm template={template} /></div>
            <div className="ml-auto flex items-center gap-1 lg:ml-0">{searchButton("lg:hidden")}{actions}</div>
          </div>
          <div className="shop-container hidden pb-1 lg:block">{links}</div>
        </>
      )}

      {template === "classic" && (
        <>
          <div className="shop-container grid h-[4.5rem] grid-cols-[1fr_auto_1fr] items-center gap-2 lg:h-24">
            <div className="flex items-center">
              {menuButton}
              <div className="hidden w-full max-w-[15rem] lg:block"><SearchForm template={template} /></div>
              {searchButton("lg:hidden max-sm:hidden")}
            </div>
            <div className="min-w-0 max-w-[50vw]">{name}</div>
            <div className="flex items-center justify-end gap-1">{searchButton("sm:hidden")}{actions}</div>
          </div>
          <div className="hidden justify-center border-t border-current/10 lg:flex">{links}</div>
        </>
      )}

      {template === "soft" && (
        <div className="shop-container py-2.5 max-sm:px-2.5">
          <div className="flex h-16 items-center gap-1 rounded-full bg-white px-2 text-stone-900 shadow-lg shadow-[var(--shop-primary)]/10 sm:gap-2 sm:px-3 lg:gap-4 lg:px-5">
            {menuButton}
            {name}
            <div className="mx-auto hidden lg:block">{links}</div>
            <div className="ml-auto flex items-center gap-1 lg:ml-0">{searchButton("")}{actions}</div>
          </div>
        </div>
      )}

      {/* The search buttons need a script, so without one the box is simply shown. */}
      <noscript>
        <div className={`shop-container pb-2 ${template === "soft" ? "" : "lg:hidden"}`}><SearchForm template={template} /></div>
      </noscript>

      {open === "search" && (
        <div className="absolute inset-x-0 top-full z-10">
          <div className="shop-container pt-2">
            <div className={`bg-white p-3 text-stone-900 shadow-xl ${template === "soft" ? "rounded-full" : ""}`}><SearchForm template={template} autoFocus /></div>
          </div>
        </div>
      )}

      {open === "categories" && (
        <div className="absolute inset-x-0 top-full z-10 hidden lg:block">
          <div className={template === "soft" ? "shop-container" : ""}>
            <div className={`bg-white text-stone-900 shadow-xl ${template === "soft" ? "rounded-[2rem]" : "border-t border-stone-200"}`}>
              <div className="shop-container py-7">
                <ul className={`grid max-h-[60vh] gap-4 overflow-y-auto ${template === "modern" ? "grid-cols-3 xl:grid-cols-4" : "grid-cols-4 xl:grid-cols-6"}`}>
                  {categories.map((c) => (
                    <li key={c.id}>
                      <Link href={`/c/${c.slug}`} onClick={close}
                        className={`group flex gap-3 p-2 hover:bg-[var(--shop-primary)]/5 ${template === "modern" ? "items-center rounded-lg" : "flex-col items-center text-center"}`}>
                        <Thumb c={c} className={{ modern: "h-16 w-14 rounded-md", classic: "h-32 w-24 rounded-t-full", soft: "h-24 w-24 rounded-full" }[template]} />
                        <span className="min-w-0 max-w-full">
                          <span className="shop-heading block truncate text-base font-bold group-hover:text-[var(--shop-primary)]">{c.name}</span>
                          <span className="block text-xs text-stone-500">{pieces(c.count)}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <Link href="/shop" onClick={close} className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-[var(--shop-primary)] hover:underline">
                  View all products <ArrowIcon className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      <dialog ref={drawer} aria-label="Menu" onClose={() => setOpen((now) => (now === "menu" ? null : now))}
        // A press on the dimmed page lands on the dialog itself.
        onClick={(event) => event.target === event.currentTarget && close()}
        className={`shop-drawer bg-white text-stone-900 lg:!hidden ${template === "soft" ? "rounded-r-[2rem]" : ""}`}>
        <div className="flex items-center justify-between gap-3 border-b border-stone-100 px-5 py-4">
          <span className="shop-heading truncate text-lg font-bold text-[var(--shop-primary)]">{storeName}</span>
          <button type="button" onClick={close} aria-label="Close menu" className={iconButton}><CloseIcon /></button>
        </div>
        <nav aria-label="Menu" className="flex-1 overflow-y-auto px-5 py-3">
          <ul className="text-sm font-semibold">
            <li><Link href="/" onClick={close} className="block py-3">Home</Link></li>
            <li><Link href="/shop" onClick={close} className="block py-3">Shop all</Link></li>
            {arrivals && <li><Link href="/#new" onClick={close} className="block py-3">New arrivals</Link></li>}
            {offers && <li><Link href="/shop?offer=1" onClick={close} className="block py-3 text-red-600">Offers</Link></li>}
          </ul>
          {categories.length > 0 && (
            <>
              <p className="mt-3 text-[11px] font-bold uppercase tracking-[0.2em] text-stone-400">Categories</p>
              <ul className="mt-2 space-y-1">
                {categories.map((c) => (
                  <li key={c.id}>
                    <Link href={`/c/${c.slug}`} onClick={close} className="flex items-center gap-3 py-1.5">
                      <Thumb c={c} className={`h-12 w-12 ${{ modern: "rounded-md", classic: "rounded-t-full", soft: "rounded-full" }[template]}`} />
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{c.name}</span>
                      <span className="text-xs text-stone-400">{c.count}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
          <ul className="mt-4 border-t border-stone-100 pt-2 text-sm text-stone-600">
            {[["/wishlist", `Wishlist${saved ? ` (${saved})` : ""}`], ["/track", "Track order"], ["/about", "About and contact"]].map(([href, label]) => (
              <li key={href}><Link href={href!} onClick={close} className="block py-3">{label}</Link></li>
            ))}
            {whatsapp && <li><a href={whatsapp} target="_blank" rel="noreferrer" className="block py-3 font-semibold text-emerald-700">Chat on WhatsApp</a></li>}
            {phone && <li><a href={`tel:${phone}`} className="block py-3">Call {phone}</a></li>}
          </ul>
        </nav>
      </dialog>
    </div>
  );
}
