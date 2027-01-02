import { mediaUrl } from "@fashionos/core";
import { parseTheme } from "@fashionos/themes";
import type { Metadata } from "next";
import Link from "next/link";
import { Garment } from "@/components/garment";
import { getCategories } from "@/lib/catalogue";
import { getStore } from "@/lib/store";

export const metadata: Metadata = { title: "Categories" };

export default async function Categories({ params }: { params: Promise<{ host: string }> }) {
  const store = await getStore((await params).host);
  if (store.status === "PAUSED") return null;
  const categories = (await getCategories(store.id)).filter((c) => c._count.products > 0);
  const shape = { modern: "rounded-md", classic: "rounded-t-full", soft: "rounded-[2rem]" }[parseTheme(store.theme).style];
  return (
    <>
      <h1 className="shop-heading mb-8 text-3xl font-semibold">Shop by category</h1>
      {categories.length === 0 ? (
        <div className="py-16 text-center">
          <p className="opacity-70">No categories yet. New pieces are on the way.</p>
          <Link href="/shop" className="shop-button mt-6">See products</Link>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4">
          {categories.map((c) => (
            <li key={c.id}>
              <Link href={`/c/${c.slug}`} className="group block text-center">
                <span className={`block overflow-hidden ${shape}`}>
                  {c.imageKey
                    ? <img src={mediaUrl(c.imageKey)} alt="" loading="lazy" className="aspect-[4/5] w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                    : <Garment names={[c.name]} seed={c.id} className="aspect-[4/5] w-full transition-transform duration-500 group-hover:scale-105" />}
                </span>
                <span className="shop-heading mt-3 block break-words text-lg font-semibold group-hover:text-[var(--shop-primary)]">{c.name}</span>
                <span className="block text-sm opacity-75">{c._count.products} {c._count.products === 1 ? "piece" : "pieces"}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
