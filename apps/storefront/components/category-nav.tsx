"use client";

import Link from "next/link";
import { useSelectedLayoutSegments } from "next/navigation";

export function CategoryNav({ categories, centred }: { categories: { slug: string; name: string }[]; centred: boolean }) {
  // Route segments, not the pathname: the proxy rewrite makes the server's path differ from the browser's.
  const [section, slug] = useSelectedLayoutSegments();
  const current = section === "c" && slug ? decodeURIComponent(slug) : section ? null : "";
  const links = [{ slug: "", name: "Home" }, ...categories];
  return (
    <nav aria-label="Categories" className={`shop-container flex gap-7 overflow-x-auto ${centred ? "sm:justify-center" : ""}`}>
      {links.map((c) => (
        <Link key={c.slug} href={c.slug ? `/c/${c.slug}` : "/"} aria-current={current === c.slug ? "page" : undefined}
          className={`flex-none border-b-2 py-3 text-[13px] font-semibold uppercase tracking-wide ${current === c.slug ? "border-[var(--shop-primary)] text-[var(--shop-primary)]" : "border-transparent hover:text-[var(--shop-primary)]"}`}>
          {c.name}
        </Link>
      ))}
    </nav>
  );
}
