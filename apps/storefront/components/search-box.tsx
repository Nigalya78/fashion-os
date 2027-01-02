"use client";

import { SearchIcon } from "@fashionos/ui";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Garment } from "./garment";
import type { Template } from "./shop-nav";

interface Found { term: string; products: { href: string; title: string; price: string; photo: string }[]; categories: { href: string; name: string }[] }

const looks: Record<Template, string> = {
  modern: "rounded-full border-stone-200 bg-stone-50 focus-within:border-[var(--shop-primary)] focus-within:bg-white",
  classic: "border-stone-300 bg-white focus-within:border-[var(--shop-primary)]",
  soft: "rounded-full border-[var(--shop-primary)]/20 bg-[var(--shop-primary)]/5 focus-within:border-[var(--shop-primary)]",
};

/** Search with products shown while typing. Without a script it is a plain form. */
export function SearchBox({ template, autoFocus = false, onLeave }: { template: Template; autoFocus?: boolean; onLeave?: () => void }) {
  const pathname = usePathname();
  const box = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  const [answered, setFound] = useState<Found | null>(null);
  const [open, setOpen] = useState(false);
  const term = text.trim();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (term.length < 2) return setFound(null);
    const stop = new AbortController();
    // After a pause, not on every letter.
    const timer = setTimeout(async () => {
      const answer = await fetch(`/search/suggest?q=${encodeURIComponent(term)}`, { signal: stop.signal }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      // Without an answer the box still searches, so nothing is said.
      if (!stop.signal.aborted) setFound(answer && { ...answer, term });
    }, 220);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [term]);

  // The arrows walk from the box through the links below it.
  function walk(event: KeyboardEvent) {
    if (event.key === "Escape") {
      // The list is about to go, and the focus with it.
      if (document.activeElement?.matches("[data-found]")) box.current?.querySelector("input")?.focus();
      return setOpen(false);
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const stops = [...(box.current?.querySelectorAll<HTMLElement>("input, [data-found]") ?? [])];
    const next = stops[stops.indexOf(document.activeElement as HTMLElement) + (event.key === "ArrowDown" ? 1 : -1)];
    if (!next) return;
    event.preventDefault();
    next.focus();
  }
  const leave = () => {
    setOpen(false);
    onLeave?.();
  };
  // While a word is still being typed its last answer stays, so the list does not blink. Another word hides it.
  const found = answered && (term.startsWith(answered.term) || answered.term.startsWith(term)) ? answered : null;
  const total = found ? found.products.length + found.categories.length : 0;
  const row = "flex items-center gap-3 px-4 py-2 text-sm hover:bg-stone-100 focus:bg-stone-100 focus:outline-none";

  return (
    <div ref={box} className="relative w-full" onKeyDown={walk} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <form action="/shop" role="search" className={`flex w-full items-center gap-2 border py-1 pl-4 pr-1 text-stone-900 ${looks[template]}`}>
        <input type="search" name="q" required maxLength={60} autoFocus={autoFocus} autoComplete="off" aria-label="Search products" placeholder="Search name or code"
          value={text} onChange={(e) => { setText(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} className="min-w-0 flex-1 bg-transparent py-1.5 text-sm outline-none" />
        <button aria-label="Search" className="flex h-9 w-9 flex-none items-center justify-center rounded-full text-stone-500 hover:text-[var(--shop-primary)]">
          <SearchIcon className="h-5 w-5" />
        </button>
      </form>
      <p role="status" className="sr-only">{open && found?.term === term && (total ? `${total} suggestions. Use the down arrow.` : "Nothing found")}</p>
      {open && found && term.length >= 2 && (
        // Keeps the press from moving the focus first, which would close the list under the finger.
        <div onMouseDown={(e) => e.preventDefault()} className="absolute right-0 top-full z-20 mt-2 max-h-[70vh] w-full min-w-72 overflow-y-auto rounded-xl border border-stone-200 bg-white py-2 text-stone-900 shadow-xl">
          {total === 0 && <p className="px-4 py-3 text-sm text-stone-600">Nothing matches “{found.term}”. Try a shorter word.</p>}
          {found.categories.map((c) => (
            <Link key={c.href} data-found href={c.href} onClick={leave} className={row}><span className="text-stone-500">Category</span><span className="font-semibold">{c.name}</span></Link>
          ))}
          {found.products.map((p) => (
            <Link key={p.href} data-found href={p.href} onClick={leave} className={row}>
              <span aria-hidden className="h-14 w-11 flex-none overflow-hidden rounded-md">
                {p.photo ? <img src={p.photo} alt="" className="h-full w-full object-cover" /> : <Garment names={[p.title]} seed={p.title} className="h-full w-full" />}
              </span>
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{p.title}</span><span className="block tabular-nums text-stone-600">{p.price}</span></span>
            </Link>
          ))}
          {found.products.length > 0 && <a data-found href={`/shop?q=${encodeURIComponent(term)}`} className={`${row} mt-1 border-t border-stone-200 pt-3 font-semibold text-[var(--shop-primary)]`}>See all results</a>}
        </div>
      )}
    </div>
  );
}
