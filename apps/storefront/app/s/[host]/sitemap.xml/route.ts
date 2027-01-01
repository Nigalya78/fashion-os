import { listProductLinks } from "@fashionos/core";
import { getCategories } from "@/lib/catalogue";
import { policyNames } from "@/lib/policies";
import { storeForRequest } from "@/lib/request";
import { siteUrl } from "@/lib/site";
import { ttlCache } from "@/lib/ttl-cache";

const links = ttlCache<Awaited<ReturnType<typeof listProductLinks>>>(10 * 60_000, 100);
const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** The pages search engines should visit. */
export async function GET(request: Request) {
  const store = await storeForRequest(request);
  if (!store || store.status === "PAUSED") return new Response("Not found", { status: 404 });
  const [products, categories, site] = await Promise.all([links(store.id, () => listProductLinks(store.id)), getCategories(store.id), siteUrl()]);
  const pages: [string, Date?][] = [
    ["/"], ["/shop"], ["/categories"], ["/about"], ["/contact"], ...Object.keys(policyNames).map((name): [string] => [`/policies/${name}`]),
    ...categories.filter((c) => c._count.products > 0).map((c): [string] => [`/c/${encodeURIComponent(c.slug)}`]),
    ...products.map((p): [string, Date] => [`/p/${encodeURIComponent(p.slug)}`, p.updatedAt]),
  ];
  const urls = pages.map(([path, changed]) => `<url><loc>${escape(new URL(path, site).href)}</loc>${changed ? `<lastmod>${changed.toISOString()}</lastmod>` : ""}</url>`);
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
