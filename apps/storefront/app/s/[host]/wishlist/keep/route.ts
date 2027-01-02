import { rateLimiter } from "@fashionos/core";
import { clientIp, isSameOrigin, storeForRequest } from "@/lib/request";
import { keepWishlist } from "@/lib/shopper";

const allow = rateLimiter(20, 60_000);

/** Sent by the page itself when a signed-in shopper's list is still only in the browser. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const store = await storeForRequest(request);
  if (!store || store.status === "PAUSED") return new Response("Shop not found", { status: 404 });
  if (!allow(`${store.id}:${clientIp(request)}`)) return new Response("Please wait a minute and try again", { status: 429 });
  await keepWishlist(store.id);
  return new Response(null, { status: 204 });
}
