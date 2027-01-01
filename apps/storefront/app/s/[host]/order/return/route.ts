import { OrderError, rateLimiter, parseProfile, requestReturn } from "@fashionos/core";
import { answerForm } from "@/lib/request";
import { canSeeOrder } from "@/lib/shopper";

const allow = rateLimiter(10, 10 * 60_000);

export async function POST(request: Request) {
  return answerForm(request, allow, async (store, form) => {
    const orderId = String(form.get("orderId") ?? "");
    if (!(await canSeeOrder(store.id, orderId))) throw new OrderError("Open the order again and try once more");
    if (!parseProfile(store.profile).returns) throw new OrderError("Please contact the shop about this order");
    await requestReturn(store.id, orderId, String(form.get("reason") ?? ""));
    return { next: form.get("back") === "/order/placed" ? "/order/placed" : `/account/orders/${orderId}` };
  });
}
