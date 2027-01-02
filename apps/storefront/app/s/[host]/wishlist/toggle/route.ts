import { isId, rateLimiter } from "@fashionos/core";
import { clientIp, isSameOrigin, readForm, seeOther, storeForRequest } from "@/lib/request";
import { saveToWishlist } from "@/lib/shopper";

const allow = rateLimiter(60, 60_000);

/** The form says which way, so a heart that is out of date on one device never undoes another's. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const [form, store] = await Promise.all([readForm(request), storeForRequest(request)]);
  const id = String(form?.get("productId") ?? "");
  const saved = String(form?.get("saved") ?? "");
  if (!isId(id) || !["0", "1"].includes(saved)) return new Response("Bad request", { status: 400 });
  if (!store || store.status === "PAUSED") return new Response("Shop not found", { status: 404 });
  if (!allow(`${store.id}:${clientIp(request)}`)) return new Response("Please wait a minute and try again", { status: 429 });
  await saveToWishlist(store.id, id, saved === "1");
  return request.headers.get("accept")?.includes("json") ? Response.json({ ok: true }) : seeOther("/wishlist");
}
