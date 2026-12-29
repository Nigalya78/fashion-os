import { addToCart } from "@fashionos/core";
import { readCart, writeCart } from "@/lib/cart";
import { isSameOrigin, readForm, seeOther, storeForRequest } from "@/lib/request";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const [form, store] = await Promise.all([readForm(request), storeForRequest(request)]);
  if (!form || !store || store.status === "PAUSED") return new Response("Bad request", { status: 400 });

  const variantId = String(form.get("variantId") ?? "").slice(0, 40);
  if (!variantId) return seeOther("/cart");
  const { lines, notice } = await addToCart(store.id, await readCart(), variantId, Number(form.get("quantity") ?? 1));
  await writeCart(lines);
  return seeOther(notice ? `/cart?notice=${notice}` : "/cart");
}
