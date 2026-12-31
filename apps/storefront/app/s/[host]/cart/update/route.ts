import { MAX_QUANTITY, setCartLine } from "@fashionos/core";
import { readCart, writeCart } from "@/lib/cart";
import { isSameOrigin, readForm, seeOther } from "@/lib/request";

/** Changes a line already in the cart. Quantity zero removes it. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const form = await readForm(request);
  if (!form) return new Response("Bad request", { status: 400 });

  const variantId = String(form.get("variantId") ?? "");
  const raw = String(form.get("quantity") ?? "").trim();
  const quantity = Number(raw);
  // An empty or odd quantity must not silently remove the item.
  if (!raw || !Number.isInteger(quantity) || quantity < 0 || quantity > MAX_QUANTITY) {
    return seeOther("/cart?notice=quantity");
  }
  const cart = await readCart();
  if (cart.some((l) => l.variantId === variantId)) await writeCart(setCartLine(cart, variantId, quantity));
  return request.headers.get("accept")?.includes("json") ? Response.json({ ok: true }) : seeOther("/cart");
}
