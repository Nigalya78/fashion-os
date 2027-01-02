import Link from "next/link";

/** Views of one page, kept in the address. The first one has no value. */
export function Tabs({ label, name, tabs, value }: { label: string; name: string; tabs: readonly (readonly [string, string, number?])[]; value: string }) {
  return (
    <nav aria-label={label} className="flex gap-1 overflow-x-auto overflow-y-hidden border-b [scrollbar-width:none] border-stone-200">
      {tabs.map(([key, text, count]) => (
        <Link key={key} href={key ? `?${name}=${key}` : "?"} aria-current={key === value ? "page" : undefined}
          className={`flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium ${key === value ? "border-brand-600 text-brand-700" : "border-transparent text-stone-600 hover:text-stone-900"}`}>
          {text}
          {!!count && <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-stone-700">{count}</span>}
        </Link>
      ))}
    </nav>
  );
}
