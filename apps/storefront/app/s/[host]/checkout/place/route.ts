import { OrderError, placeCodOrder, priceCart, rateLimiter } from "@fashionos/core";
import { cookies } from "next/headers";
import { cookieOptions, readCart } from "@/lib/cart";
import { clientIp, isSameOrigin, readForm, storeForRequest } from "@/lib/request";
import { writeDetails } from "@/lib/shopper";

// Stops bulk fake orders. Not lower, because many phones share one mobile network address.
const allow = rateLimiter(8, 10 * 60_000);

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return fail("Forbidden", 403);
  const store = await storeForRequest(request);
  if (!store) return fail("Shop not found", 404);
  if (!allow(`${store.id}:${clientIp(request)}`)) return fail("Too many attempts. Try again in a few minutes.", 429);

  const form = await readForm(request);
  if (!form) return fail("Bad request", 400);
  try {
    // Items no longer on sale are not shown in the cart, so they are not ordered either.
    const { items } = await priceCart(store.id, store.shipping, await readCart());
    const order = await placeCodOrder({
      storeId: store.id,
      lines: items.map(({ variantId, quantity }) => ({ variantId, quantity })),
      address: Object.fromEntries(form),
      checkoutKey: String(form.get("checkoutKey")),
      expectedTotalPaise: Number(form.get("expectedTotal")),
      couponCode: String(form.get("coupon") ?? ""),
    });
    const jar = await cookies();
    jar.delete("cart");
    jar.delete("coupon");
    await writeDetails(form);
    // Only the browser that placed the order can see its confirmation.
    jar.set("last_order", order.id, { ...cookieOptions, maxAge: 60 * 60 });
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof OrderError) return Response.json({ error: error.message, fields: error.fields }, { status: 422 });
    throw error;
  }
}
