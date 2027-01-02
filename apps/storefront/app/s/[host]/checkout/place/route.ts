import { addressSchema, expireUnpaid, mailOrder, OrderError, parseCart, placeOrder, rateLimiter, saveShopperAddress } from "@fashionos/core";
import { cookies } from "next/headers";
import { after } from "next/server";
import { clientIp, isSameOrigin, readForm, storeForRequest } from "@/lib/request";
import { getShopper, rememberOrder, writeDetails } from "@/lib/shopper";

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
  const shopper = await getShopper(store.id);
  try {
    const place = () => placeOrder({
      storeId: store.id,
      // What the checkout page listed, so nothing is added or left out without the shopper seeing it.
      lines: parseCart(String(form.get("items") ?? "")),
      address: Object.fromEntries(form),
      checkoutKey: String(form.get("checkoutKey")),
      expectedTotalPaise: Number(form.get("expectedTotal")),
      couponCode: String(form.get("coupon") ?? ""),
      accountId: shopper?.id,
      payment: String(form.get("payment") ?? "COD"),
    });
    const order = await place().catch(async (error) => {
      // The last one may be kept aside for somebody whose time to pay is over.
      if (!(error instanceof OrderError) || error.fields || !(await expireUnpaid(store.id).catch(() => 0))) throw error;
      return place();
    });
    const jar = await cookies();
    jar.delete("cart");
    jar.delete("coupon");
    if (!shopper) await writeDetails(form);
    else if (form.get("remember") === "on") {
      // The order exists by now, so a failure here must not be reported as a failed order.
      await saveShopperAddress(store.id, shopper.id, Object.fromEntries(form)).catch((error) => console.error("Could not save the address", error));
    }
    // Only the browser that placed the order can see its confirmation.
    await rememberOrder(order.id);
    // A retry finds the order already placed, which may hold what was typed the first time.
    const typed = addressSchema.parse(Object.fromEntries(form));
    const saved = order.shippingAddress as Record<string, unknown>;
    const kept = Object.entries(typed).some(([field, value]) => saved[field] !== value);
    // Items of people who never paid go back on sale for the next shopper.
    after(() => Promise.all([mailOrder(store.id, order.id), expireUnpaid(store.id)]));
    const pay = order.paymentMethod === "RAZORPAY" && order.status === "PENDING_PAYMENT";
    return Response.json({ ok: true, next: `/order/${pay ? "online" : "placed"}?order=${order.id}${kept ? "&kept=1" : ""}` });
  } catch (error) {
    if (error instanceof OrderError) return Response.json({ error: error.message, fields: error.fields }, { status: 422 });
    throw error;
  }
}
