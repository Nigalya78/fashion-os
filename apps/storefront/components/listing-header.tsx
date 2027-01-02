import Link from "next/link";
import { pieces } from "@/lib/pieces";
import { Photo } from "./photo";
import type { Template } from "./shop-nav";

/** The top of a list of products, in the shop's template. */
export function ListingHeader({ template, eyebrow, title, text, count, imageKey }: {
  template: Template; eyebrow: string; title: string; text?: string; count?: number; imageKey?: string;
}) {
  const look = {
    modern: { box: "flex items-end justify-between gap-6 border-b border-current/15 pb-5", words: "", image: "h-28 w-24 rounded-[2px] sm:h-36 sm:w-28" },
    classic: { box: "flex flex-col-reverse items-center gap-4 border-b-4 border-double border-[var(--shop-primary)]/40 pb-6 text-center", words: "", image: "h-36 w-28 rounded-t-full" },
    soft: { box: "flex flex-col-reverse items-center gap-4 rounded-[2rem] bg-[var(--shop-primary)]/10 px-4 py-8 text-center sm:rounded-[2.5rem]", words: "", image: "h-28 w-28 rounded-full border-4 border-white" },
  }[template];
  return (
    <header className="mb-6">
      <nav aria-label="Breadcrumb" className="mb-4 flex gap-2 text-sm opacity-70">
        <Link href="/" className="py-1 hover:underline">Home</Link>
        <span aria-hidden className="py-1">/</span>
        <span className="truncate py-1">{title}</span>
      </nav>
      <div className={look.box}>
        <div className="min-w-0 max-w-2xl">
          <p className="shop-eyebrow">{eyebrow}</p>
          <h1 className="shop-heading shop-title break-words">{title}</h1>
          {text && <p className="mt-2 text-sm opacity-75 sm:text-base">{text}</p>}
          {count !== undefined && <p className="mt-2 text-sm opacity-75">{pieces(count)}</p>}
        </div>
        {imageKey && <Photo photoKey={imageKey} alt="" eager sizes="144px" className={`flex-none object-cover ${look.image}`} />}
      </div>
    </header>
  );
}

/** One tap from any list to another. */
export function CategoryChips({ categories, active }: { categories: { id: string; slug: string; name: string }[]; active?: string }) {
  const chip = (on: boolean) => `flex-none rounded-full border px-4 py-2 text-sm font-medium ${on
    ? "border-[var(--shop-primary)] bg-[var(--shop-primary)] text-white" : "border-current/20 hover:border-[var(--shop-primary)] hover:text-[var(--shop-primary)]"}`;
  return (
    <nav aria-label="Categories" className="mb-5 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
      <Link href="/shop" className={chip(active === "")} aria-current={active === "" ? "page" : undefined}>All</Link>
      {categories.map((c) => (
        <Link key={c.id} href={`/c/${c.slug}`} className={chip(active === c.slug)} aria-current={active === c.slug ? "page" : undefined}>{c.name}</Link>
      ))}
    </nav>
  );
}
