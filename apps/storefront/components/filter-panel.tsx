import { formatPaise, SORTS } from "@fashionos/core";
import { CloseIcon } from "@fashionos/ui";
import Link from "next/link";
import { filterQuery, type Filters } from "@/lib/filters";

const choice = "flex cursor-pointer items-center gap-2 rounded-full border border-stone-300 px-4 py-2 text-sm has-[:checked]:border-[var(--shop-primary)] has-[:checked]:bg-[var(--shop-primary)]/10 has-[:checked]:font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--shop-primary)]";

function Choices({ title, name, value, options }: {
  title: string; name: string; value: string; options: { value: string; label: string; hex?: string }[];
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{title}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={o.value} className={choice}>
            <input type="radio" name={name} value={o.value} defaultChecked={value === o.value} className="sr-only" />
            {o.hex && <span aria-hidden className="h-4 w-4 rounded-full border border-black/10" style={{ background: o.hex }} />}
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Sort and filter in a panel: from the bottom on phones, from the side on wide screens.
 * The browser's own popover and a plain form, so it works without a script.
 */
export function FilterPanel({ filters, path, sizes, colours }: {
  filters: Filters; path: string; sizes: string[]; colours: { name: string; hex: string }[];
}) {
  // What is narrowing the list now, each with the address that drops it.
  const without = (change: Partial<Filters>) => {
    const query = filterQuery({ ...filters, ...change }).toString();
    return query ? `${path}?${query}` : path;
  };
  const active = [
    filters.size && { label: `Size ${filters.size}`, href: without({ size: "" }) },
    filters.colour && { label: filters.colour, href: without({ colour: "" }) },
    filters.max && { label: `Under ${formatPaise(filters.max * 100)}`, href: without({ max: 0 }) },
    filters.inStock && { label: "In stock", href: without({ inStock: false }) },
    filters.onOffer && { label: "On offer", href: without({ onOffer: false }) },
  ].filter((x) => !!x);
  const clear = without({ size: "", colour: "", max: 0, inStock: false, onOffer: false, sort: "" });

  return (
    <div className="mb-6 flex flex-wrap items-center gap-2">
      <button type="button" popoverTarget="filters" className="flex items-center gap-2 rounded-full border border-current/25 bg-white px-5 py-2.5 text-sm font-semibold text-stone-900 hover:border-[var(--shop-primary)]">
        <svg viewBox="0 0 24 24" aria-hidden className="h-4 w-4 fill-none stroke-current" strokeWidth={2} strokeLinecap="round"><path d="M3 6h18M6 12h12M10 18h4" /></svg>
        Sort and filter{active.length > 0 && ` (${active.length})`}
      </button>
      {active.map((a) => (
        <Link key={a.label} href={a.href} aria-label={`Remove filter: ${a.label}`} className="flex items-center gap-1.5 rounded-full bg-[var(--shop-primary)]/10 px-3 py-2 text-sm font-medium">
          {a.label} <CloseIcon className="h-3.5 w-3.5" />
        </Link>
      ))}
      {(active.length > 0 || filters.sort) && <Link href={clear} className="px-1 py-2 text-sm underline">Clear all</Link>}

      <div id="filters" popover="auto" aria-label="Sort and filter" className="shop-filters bg-white text-stone-900 shadow-2xl">
        <form action={path} className="flex min-h-full flex-col">
          {filters.search && <input type="hidden" name="q" value={filters.search} />}
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-stone-200 bg-white px-5 py-3">
            <h2 className="font-semibold">Sort and filter</h2>
            <button type="button" popoverTarget="filters" popoverTargetAction="hide" aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-stone-100"><CloseIcon /></button>
          </div>
          <div className="flex-1 space-y-6 p-5">
            <Choices title="Sort by" name="sort" value={filters.sort || "new"} options={Object.entries(SORTS).map(([value, label]) => ({ value, label }))} />
            {sizes.length > 0 && <Choices title="Size" name="size" value={filters.size} options={[{ value: "", label: "Any" }, ...sizes.map((s) => ({ value: s, label: s }))]} />}
            {colours.length > 0 && <Choices title="Colour" name="colour" value={filters.colour} options={[{ value: "", label: "Any" }, ...colours.map((c) => ({ value: c.name, label: c.name, hex: c.hex }))]} />}
            <label className="block text-sm font-semibold">
              Highest price (₹)
              <input name="max" type="number" min={1} inputMode="numeric" defaultValue={filters.max || ""} placeholder="Any" className="shop-input font-normal" />
            </label>
            <div className="flex flex-wrap gap-2">
              <label className={choice}><input type="checkbox" name="stock" value="1" defaultChecked={filters.inStock} className="accent-[var(--shop-primary)]" /> In stock</label>
              <label className={choice}><input type="checkbox" name="offer" value="1" defaultChecked={filters.onOffer} className="accent-[var(--shop-primary)]" /> On offer</label>
            </div>
          </div>
          <div className="sticky bottom-0 border-t border-stone-200 bg-white p-4">
            <button className="shop-button w-full">Show products</button>
          </div>
        </form>
      </div>
    </div>
  );
}
