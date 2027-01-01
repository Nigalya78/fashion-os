import { addToCart, getOrder, rateLimiter, type CartNotice } from "@fashionos/core";
import { readCart, writeCart } from "@/lib/cart";
import { clientIp, isSameOrigin, readForm, seeOther, storeForRequest } from "@/lib/request";
import { canSeeOrder } from "@/lib/shopper";

const allow = rateLimiter(10, 60_000);

/** Puts what is still on sale from an earlier order into the cart, at today's prices. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const [form, store] = await Promise.all([readForm(request), storeForRequest(request)]);
  const orderId = String(form?.get("orderId") ?? "");
  if (!store) return seeOther("/account");
  if (!allow(`${store.id}:${clientIp(request)}`)) return new Response("Too many tries. Wait a minute.", { status: 429 });
  if (!(await canSeeOrder(store.id, orderId))) return seeOther("/account");
  const order = await getOrder(store.id, orderId);
  let lines = await readCart();
  let problem: CartNotice | undefined;
  for (const item of order?.items ?? []) {
    const added = item.variantId ? await addToCart(store.id, lines, item.variantId, item.quantity) : { lines, notice: "unavailable" as const };
    lines = added.lines;
    problem ??= added.notice;
  }
  await writeCart(lines);
  return seeOther(problem ? `/cart?notice=${problem}` : "/cart");
}
