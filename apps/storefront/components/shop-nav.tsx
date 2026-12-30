"use client";

import { ArrowIcon, BagIcon, CloseIcon, MenuIcon, SearchIcon } from "@fashionos/ui";
import Link from "next/link";
import { useSelectedLayoutSegments } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Garment } from "./garment";

interface Category { id: string; slug: string; name: string; count: number; image: string }

interface Props { storeName: string; logo: string; categories: Category[]; items: number; saved: number; centred: boolean }

const pieces = (n: number) => `${n} ${n === 1 ? "piece" : "pieces"}`;
const iconButton = "flex h-10 w-10 flex-none items-center justify-center rounded-full hover:bg-[var(--shop-primary)]/10 hover:text-[var(--shop-primary)]";

function SearchForm({ autoFocus = false }: { autoFocus?: boolean }) {
  return (
    // A plain form, so search works before the page's script has loaded.
    <form action="/shop" role="search" className="flex w-full items-center gap-2 rounded-full border border-[var(--shop-primary)]/25 bg-white px-4 py-2 text-stone-900 focus-within:border-[var(--shop-primary)]">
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

export function ShopNav({ storeName, logo, categories, items, saved, centred }: Props) {
  // Route segments, not the pathname: the proxy rewrite makes the server's path differ from the browser's.
  const [section, slug] = useSelectedLayoutSegments();
  const [open, setOpen] = useState<"menu" | "categories" | "search" | null>(null);
  const header = useRef<HTMLDivElement>(null);
  const toggle = (panel: NonNullable<typeof open>) => setOpen(open === panel ? null : panel);

  // Close whatever is open after moving to another page, on Escape and on an outside click.
  useEffect(() => setOpen(null), [section, slug]);
  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => event.key === "Escape" && setOpen(null);
    const press = (event: PointerEvent) => !header.current?.contains(event.target as Node) && setOpen(null);
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", press);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", press);
    };
  }, [open]);

  const link = (active: boolean) =>
    `flex items-center gap-1 border-b-2 py-2 text-[13px] font-semibold uppercase tracking-wide ${active ? "border-[var(--shop-primary)] text-[var(--shop-primary)]" : "border-transparent hover:text-[var(--shop-primary)]"}`;
  const current = (active: boolean) => (active ? ("page" as const) : undefined);
  const home = section === undefined;
  const current_slug = section === "c" && slug ? decodeURIComponent(slug) : "";

  const links = (
    <nav aria-label="Main" className="flex items-center gap-7">
      <Link href="/" className={link(home)} aria-current={current(home)}>Home</Link>
      <Link href="/shop" className={link(section === "shop")} aria-current={current(section === "shop")}>Shop</Link>
      {categories.length > 0 && (
        <button type="button" onClick={() => toggle("categories")} aria-expanded={open === "categories"} className={link(section === "c")}>
          Categories <ArrowIcon className={`h-3 w-3 rotate-90 transition-transform ${open === "categories" ? "-rotate-90" : ""}`} />
        </button>
      )}
      {categories.slice(0, 3).map((c) => (
        <Link key={c.id} href={`/c/${c.slug}`} className={`${link(current_slug === c.slug)} max-xl:hidden`} aria-current={current(current_slug === c.slug)}>
          {c.name}
        </Link>
      ))}
    </nav>
  );

  return (
    <div ref={header} className="relative">
      <div className="shop-container flex h-[4.5rem] items-center gap-2 lg:gap-8">
        <button type="button" onClick={() => toggle("menu")} aria-label="Menu" aria-expanded={open === "menu"} className={`${iconButton} -ml-2 lg:hidden`}>
          {open === "menu" ? <CloseIcon /> : <MenuIcon />}
        </button>
        <Link href="/" className={`shop-heading min-w-0 truncate text-xl font-bold text-[var(--shop-primary)] sm:text-2xl ${centred ? "flex-1 text-center lg:pl-64" : ""}`}>
          {logo ? <><img src={logo} alt="" className="mr-2 inline-block h-10 w-10 rounded-full object-cover align-middle" /><span className="align-middle">{storeName}</span></> : storeName}
        </Link>
        {!centred && <div className="hidden lg:block">{links}</div>}
        <div className="ml-auto flex items-center gap-1">
          <div className={`hidden w-56 lg:block xl:w-64 ${centred ? "" : "mr-2"}`}><SearchForm /></div>
          <button type="button" onClick={() => toggle("search")} aria-label="Search" aria-expanded={open === "search"} className={`${iconButton} lg:hidden`}>
            <SearchIcon />
          </button>
          <Link href="/wishlist" aria-label={`Wishlist, ${saved} items`} className={`${iconButton} relative max-sm:hidden`}>
            <svg viewBox="0 0 24 24" aria-hidden className="h-6 w-6 fill-none stroke-current" strokeWidth={1.7}><path d="M12 20s-8-4.6-8-10.4A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8 2.6C20 15.4 12 20 12 20z" /></svg>
            <Count value={saved} />
          </Link>
          <Link href="/cart" aria-label={`Cart, ${items} items`} className={`${iconButton} relative -mr-2`}>
            <BagIcon className="h-6 w-6" />
            <Count value={items} />
          </Link>
        </div>
      </div>
      {centred && <div className="hidden justify-center border-t border-current/10 py-1 lg:flex">{links}</div>}

      {open === "search" && <div className="shop-container pb-3 lg:hidden"><SearchForm autoFocus /></div>}

      {open === "categories" && (
        <div className="absolute inset-x-0 top-full hidden border-t border-stone-100 bg-white text-stone-900 shadow-xl lg:block">
          <div className="shop-container py-6">
            <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.2em] text-stone-400">Browse by category</p>
            <ul className="grid max-h-[55vh] grid-cols-3 gap-2 overflow-y-auto xl:grid-cols-4">
              {categories.map((c) => (
                <li key={c.id}>
                  <Link href={`/c/${c.slug}`} onClick={() => setOpen(null)} className="group flex items-center gap-3 rounded-xl p-2.5 hover:bg-[var(--shop-primary)]/5">
                    {c.image ? <img src={c.image} alt="" loading="lazy" className="h-14 w-12 flex-none rounded-lg object-cover" />
                      : <Garment names={[c.name]} seed={c.id} className="h-14 w-12 flex-none rounded-lg" />}
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold group-hover:text-[var(--shop-primary)]">{c.name}</span>
                      <span className="block text-xs text-stone-500">{pieces(c.count)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <Link href="/shop" onClick={() => setOpen(null)} className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-[var(--shop-primary)] hover:underline">
              View all products <ArrowIcon className="h-4 w-4" />
            </Link>
          </div>
        </div>
      )}

      {open === "menu" && (
        <nav aria-label="Menu" className="absolute inset-x-0 top-full max-h-[70vh] overflow-y-auto border-t border-stone-100 bg-white text-stone-900 shadow-xl lg:hidden">
          <ul className="shop-container divide-y divide-stone-100 py-2 text-sm font-semibold">
            <li><Link href="/" onClick={() => setOpen(null)} className="block py-3.5">Home</Link></li>
            <li><Link href="/shop" onClick={() => setOpen(null)} className="block py-3.5">All products</Link></li>
            {categories.map((c) => (
              <li key={c.id}>
                <Link href={`/c/${c.slug}`} onClick={() => setOpen(null)} className="flex justify-between gap-4 py-3.5">
                  {c.name} <span className="font-normal text-stone-400">{c.count}</span>
                </Link>
              </li>
            ))}
            {[["/wishlist", `Wishlist${saved ? ` (${saved})` : ""}`], ["/track", "Track order"], ["/about", "About and contact"]].map(([href, label]) => (
              <li key={href}><Link href={href!} onClick={() => setOpen(null)} className="block py-3.5">{label}</Link></li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
