import { allowTry, findOrderForShopper, rateLimiter } from "@fashionos/core";
import { clientIp, isSameOrigin, readForm, seeOther, storeForRequest } from "@/lib/request";
import { rememberOrder } from "@/lib/shopper";

// Order numbers are easy to guess, so the phone must match and tries are limited.
const allow = rateLimiter(10, 10 * 60_000);

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const [form, store] = await Promise.all([readForm(request), storeForRequest(request)]);
  if (!form || !store) return new Response("Bad request", { status: 400 });
  if (!allow(`${store.id}:${clientIp(request)}`)) return seeOther("/track?problem=wait");
  const number = String(form.get("number") ?? "");
  // Whatever address the guesses come from, one order is only tried so often.
  if (!(await allowTry(`track:${store.id}:${number.replace(/\D/g, "")}`, 20, 10))) return seeOther("/track?problem=wait");
  const order = await findOrderForShopper(store.id, number, String(form.get("phone") ?? ""));
  if (!order) return seeOther("/track?problem=none");
  await rememberOrder(order.id);
  return seeOther(`/order/placed?order=${order.id}`);
}
