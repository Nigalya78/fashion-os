import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { ProductGrid } from "@/components/product-grid";
import { getCategories } from "@/lib/catalogue";
import { rateLimiter } from "@/lib/rate-limit";
import { getStore } from "@/lib/store";

type Props = { params: Promise<{ host: string }>; searchParams: Promise<{ q?: string; cursor?: string }> };

export const metadata: Metadata = { title: "All products" };

// Each new search reads the database, so one address gets a fair share.
const allow = rateLimiter(30, 60_000);

export default async function Shop({ params, searchParams }: Props) {
  const store = await getStore((await params).host);
  if (store.status === "PAUSED") return null;
  const { q, cursor } = await searchParams;
  const search = typeof q === "string" ? q.trim().slice(0, 60) : "";
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const busy = search !== "" && !allow(`${store.id}:${ip}`);
  const categories = await getCategories(store.id);
  const chip = "flex-none rounded-full border px-4 py-1.5 text-sm font-medium";

  return (
    <>
      <header className="mb-6">
        <p className="shop-eyebrow">{search ? "Search" : "The collection"}</p>
        <h1 className="shop-heading shop-title break-words">{search ? `Results for “${search}”` : "All products"}</h1>
      </header>
      <nav aria-label="Categories" className="mb-8 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
        <Link href="/shop" className={`${chip} ${search ? "border-current/20" : "border-[var(--shop-primary)] bg-[var(--shop-primary)] text-white"}`}>All</Link>
        {categories.map((c) => (
          <Link key={c.id} href={`/c/${c.slug}`} className={`${chip} border-current/20 hover:border-[var(--shop-primary)] hover:text-[var(--shop-primary)]`}>{c.name}</Link>
        ))}
      </nav>
      {busy
        ? <p role="alert" className="py-20 text-center">Too many searches. Please wait a minute and try again.</p>
        : <ProductGrid storeId={store.id} cursor={typeof cursor === "string" ? cursor : undefined} search={search || undefined} />}
    </>
  );
}
