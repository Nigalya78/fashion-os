import { normaliseCode, rateLimiter } from "@fashionos/core";
import { cookies } from "next/headers";
import { cookieOptions } from "@/lib/cart";
import { clientIp, isSameOrigin, readForm, seeOther, storeForRequest } from "@/lib/request";

// Slows anyone guessing codes.
const allow = rateLimiter(10, 60_000);

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const [form, store] = await Promise.all([readForm(request), storeForRequest(request)]);
  if (!form || !store) return new Response("Bad request", { status: 400 });
  if (!allow(`${store.id}:${clientIp(request)}`)) return new Response("Too many tries. Wait a minute.", { status: 429 });
  const code = normaliseCode(String(form.get("code") ?? ""));
  const jar = await cookies();
  if (code) jar.set("coupon", code, cookieOptions);
  else jar.delete("coupon");
  return seeOther("/cart");
}
