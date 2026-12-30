import { findOrderForShopper, rateLimiter } from "@fashionos/core";
import { cookies } from "next/headers";
import { cookieOptions } from "@/lib/cart";
import { clientIp, isSameOrigin, readForm, seeOther, storeForRequest } from "@/lib/request";

// Order numbers are easy to guess, so the phone must match and tries are limited.
const allow = rateLimiter(10, 10 * 60_000);

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const [form, store] = await Promise.all([readForm(request), storeForRequest(request)]);
  if (!form || !store) return new Response("Bad request", { status: 400 });
  if (!allow(`${store.id}:${clientIp(request)}`)) return seeOther("/track?problem=wait");
  const order = await findOrderForShopper(store.id, String(form.get("number") ?? ""), String(form.get("phone") ?? ""));
  if (!order) return seeOther("/track?problem=none");
  (await cookies()).set("last_order", order.id, { ...cookieOptions, maxAge: 60 * 60 });
  return seeOther("/order/placed");
}
