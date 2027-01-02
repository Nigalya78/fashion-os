import { Button, buttonClasses, controlClasses, SearchIcon } from "@fashionos/ui";
import Link from "next/link";
import type { ReactNode } from "react";

/** A plain GET form, so search and filters live in the address and need no script. */
export function SearchBar({ q, placeholder, children }: { q: string; placeholder: string; children?: ReactNode }) {
  return (
    <form className="flex flex-wrap items-center gap-2 border-b border-stone-100 px-5 py-4" role="search">
      <label className="min-w-40 flex-1 max-lg:has-[~label]:basis-full">
        <span className="sr-only">Search</span>
        <input className={`${controlClasses} !mt-0`} type="search" name="q" defaultValue={q} maxLength={60} placeholder={placeholder} />
      </label>
      {children}
      <Button type="submit" variant="secondary"><SearchIcon className="h-4 w-4" /> <span className="max-sm:sr-only">Search</span></Button>
    </form>
  );
}

export function Pager({ path, query, next, paged }: { path: string; query: Record<string, string>; next?: string; paged: boolean }) {
  if (!next && !paged) return null;
  const href = (cursor?: string) => {
    const params = new URLSearchParams(Object.entries(query).filter(([, value]) => value));
    if (cursor) params.set("cursor", cursor);
    return params.size ? `${path}?${params}` : path;
  };
  return (
    <div className="flex justify-between gap-2 border-t border-stone-100 px-5 py-4">
      {paged ? <Link href={href()} className={buttonClasses("secondary")}>First page</Link> : <span />}
      {next && <Link href={href(next)} className={buttonClasses("secondary")}>Next page</Link>}
    </div>
  );
}
