import { formatPaise, mediaUrl, rateLimiter, suggestProducts } from "@fashionos/core";
import { getCategories } from "@/lib/catalogue";
import { clientIp, storeForRequest } from "@/lib/request";
import { ttlCache } from "@/lib/ttl-cache";

// High, because many phones share one mobile network address and every pause in typing asks once.
const allow = rateLimiter(120, 60_000);
const found = ttlCache<Awaited<ReturnType<typeof suggestProducts>>>(30_000);

/** What to offer under the search box. */
export async function GET(request: Request) {
  const term = (new URL(request.url).searchParams.get("q") ?? "").trim().replace(/\s+/g, " ").toLowerCase().slice(0, 60);
  const store = await storeForRequest(request);
  if (!store || store.status === "PAUSED") return Response.json({ error: "Shop not found" }, { status: 404 });
  if (term.length < 2) return Response.json({ products: [], categories: [] });
  if (!allow(`${store.id}:${clientIp(request)}`)) return Response.json({ error: "Too many requests" }, { status: 429 });
  const [products, categories] = await Promise.all([found(JSON.stringify([store.id, term]), () => suggestProducts(store.id, term)), getCategories(store.id)]);
  return Response.json({
    products: products.map((p) => ({ href: `/p/${p.slug}`, title: p.title, price: formatPaise(p.minPricePaise), photo: p.images[0] ? mediaUrl(p.images[0].key, true) : "" })),
    categories: categories.filter((c) => c._count.products > 0 && c.name.toLowerCase().includes(term)).slice(0, 3).map((c) => ({ href: `/c/${c.slug}`, name: c.name })),
  }, { headers: { "Cache-Control": "private, max-age=30" } });
}
