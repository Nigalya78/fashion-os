import { formatPaise, mediaUrl, parseShipping, priceCart, variantLabel } from "@fashionos/core";
import { readCart } from "@/lib/cart";
import { storeForRequest } from "@/lib/request";
import { readCoupon } from "@/lib/shopper";

/** The cart for the slide-out panel, at current prices. */
export async function GET(request: Request) {
  const store = await storeForRequest(request);
  if (!store || store.status === "PAUSED") return Response.json({ error: "Shop not found" }, { status: 404 });
  const lines = await readCart();
  const cart = await priceCart(store.id, store.shipping, lines, await readCoupon());
  const { freeAbovePaise } = parseShipping(store.shipping);
  const short = freeAbovePaise !== null && cart.shippingPaise > 0 ? freeAbovePaise - cart.subtotalPaise : 0;
  return Response.json({
    // No longer sold, but still taking up room in the cart's cookie.
    gone: lines.filter((l) => !cart.items.some((i) => i.variantId === l.variantId)).map((l) => l.variantId),
    items: cart.items.map((i) => ({
      id: i.variantId, title: i.variant.product.title, href: `/p/${i.variant.product.slug}`, choice: variantLabel(i.variant), quantity: i.quantity,
      total: formatPaise(i.totalPaise), photo: i.photoKey ? mediaUrl(i.photoKey, true) : "", stock: i.variant.stock, available: i.available,
    })),
    subtotal: formatPaise(cart.subtotalPaise),
    discount: cart.discountPaise ? formatPaise(cart.discountPaise) : "",
    delivery: cart.shippingPaise ? formatPaise(cart.shippingPaise) : "Free",
    total: formatPaise(cart.totalPaise),
    short: short > 0 ? formatPaise(short) : "",
    canCheckout: cart.canCheckout,
  }, { headers: { "Cache-Control": "no-store" } });
}
