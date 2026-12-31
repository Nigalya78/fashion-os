import { addToCart, rateLimiter } from "@fashionos/core";
import { readCart, writeCart } from "@/lib/cart";
import { clientIp, isSameOrigin, readForm, seeOther, storeForRequest } from "@/lib/request";

const allow = rateLimiter(20, 60_000);

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const [form, store] = await Promise.all([readForm(request), storeForRequest(request)]);
  if (!form || !store || store.status === "PAUSED") return new Response("Bad request", { status: 400 });
  if (!allow(`${store.id}:${clientIp(request)}`)) return new Response("Too many requests. Wait a minute.", { status: 429 });

  const variantId = String(form.get("variantId") ?? "").slice(0, 40);
  if (!variantId) return seeOther("/cart");
  const { lines, notice } = await addToCart(store.id, await readCart(), variantId, Number(form.get("quantity") ?? 1));
  await writeCart(lines);
  // A list page adds in place and says what happened itself.
  if (request.headers.get("accept")?.includes("json")) return Response.json({ notice: notice ?? null });
  if (notice) return seeOther(`/cart?notice=${notice}`);
  // "Buy now" goes straight to the address form.
  return seeOther(form.get("next") === "checkout" ? "/checkout" : "/cart");
}
