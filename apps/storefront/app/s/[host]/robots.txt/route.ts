import { storeForRequest } from "@/lib/request";
import { siteUrl } from "@/lib/site";

// Private or endless pages, of no use in search results.
const hidden = ["/account", "/cart", "/checkout", "/order/", "/search/", "/track", "/wishlist", "/shop?*q="];

export async function GET(request: Request) {
  const store = await storeForRequest(request);
  const open = store && store.status !== "PAUSED";
  const lines = open ? [...hidden.map((path) => `Disallow: ${path}`), "", `Sitemap: ${new URL("/sitemap.xml", await siteUrl(store.domain)).href}`] : ["Disallow: /"];
  return new Response(["User-agent: *", ...lines, ""].join("\n"), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
